import { test, expect, expectRequests, factories, signInAs, tab } from "./support";

const original = factories.orderDetailOf({
  id: "action-order",
  referenceCode: "REF-ACTION",
  currentStatus: "confirmed",
  preferredPickupDate: "2099-10-01",
  preferredDeliveryDate: "2099-10-02",
  canRate: false,
  rating: null,
});
const nextDate = "2099-10-15";
const detailPath = "GET /api/customer/bookings/action-order";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  // The order page reads rider tracking once an order is on its way.
  api.set({
    "GET /api/customer/bookings/:id/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
});

test("cancellation supports keyboard navigation and cannot close while the request is pending", async ({
  page,
  api,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({
    [detailPath]: { json: original },
    "PATCH /api/customer/bookings/action-order/cancel": async () => {
      await held;
      return { status: 409, json: { message: "Order changed. Refresh before trying again." } };
    },
  });
  await page.goto("/member/bookings/action-order");
  const trigger = page.getByRole("button", { name: "Cancel booking", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Cancel this booking?" });
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await tab(page);
  await expect(dialog.getByRole("button", { name: "Confirm cancellation" })).toBeFocused();
  await tab(page, { shift: true });
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(cancels.count).toBe(0);
  await page.keyboard.press("Enter");
  try {
    await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
    await cancels.toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
    release();
    await expect(dialog.getByRole("alert")).toContainText("Order changed");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await cancels.toHaveCount(1);
  } finally {
    release();
  }
});

test("cancellation requires confirmation and refreshes the returned status", async ({
  page,
  api,
}) => {
  let current = { ...original };
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({
    [detailPath]: () => ({ json: current }),
    "PATCH /api/customer/bookings/action-order/cancel": () => {
      current = { ...current, currentStatus: "cancelled" };
      return { json: { id: current.id, currentStatus: "cancelled" } };
    },
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  expect(cancels.count).toBe(0);
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByRole("status")).toContainText("Booking cancelled.");
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  await cancels.toHaveBodies([{}]);
});

test("fresh status prevents cancellation when the rider has already started", async ({
  page,
  api,
}) => {
  let current = { ...original };
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({ [detailPath]: () => ({ json: current }) });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  current = { ...current, currentStatus: "out_for_delivery" };
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("no longer available");
  expect(cancels.count).toBe(0);
});

test("reschedule moves delivery, preserves a valid pickup, checks capacity and shows server-confirmed dates", async ({
  page,
  api,
}, info) => {
  let current = { ...original };
  let remaining = 0;
  const reschedules = expectRequests(
    page,
    "PATCH",
    "/api/customer/bookings/action-order/reschedule",
  );
  api.set({
    [detailPath]: () => ({ json: current }),
    "GET /api/customer/ai/capacity/:date": () => ({
      json: factories.capacity({
        date: nextDate,
        remainingCapacity: remaining,
        totalCapacity: 10,
        usedCapacity: 10 - remaining,
        source: "test",
      }),
    }),
    "PATCH /api/customer/bookings/action-order/reschedule": () => {
      current = { ...current, preferredDeliveryDate: nextDate };
      return { json: current };
    },
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Pickup stays on its current date");
  await page.getByLabel("New delivery date").fill(nextDate);
  await expect(page.getByRole("dialog")).toContainText("Pickup stays on 2099-10-01.");
  await page.getByRole("button", { name: "Confirm reschedule" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("no available capacity");
  expect(reschedules.count).toBe(0);
  await page.screenshot({ path: info.outputPath("reschedule.png"), fullPage: true });
  remaining = 2;
  await page.getByRole("button", { name: "Confirm reschedule" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Delivery rescheduled. Pickup is scheduled for 2099-10-01.",
  );
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("main")).toContainText(nextDate);
  await expect(page.getByRole("main")).toContainText("2099-10-01");
  await reschedules.toHaveBodies([{ newDate: nextDate }]);
});

test("rating uses server eligibility, submits once and displays the saved feedback", async ({
  page,
  api,
}, info) => {
  const rating = factories.rating({ orderId: original.id });
  let current = { ...original, currentStatus: "delivered", canRate: true };
  const ratings = expectRequests(page, "POST", "/api/customer/bookings/action-order/rating");
  api.set({
    [detailPath]: () => ({ json: current }),
    "POST /api/customer/bookings/action-order/rating": () => {
      current = { ...current, canRate: false, rating };
      return { json: rating };
    },
  });
  await page.goto("/member/bookings/action-order");
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Rate delivery" }).click();
  await page.getByRole("radio", { name: "4 stars" }).check();
  await page.getByLabel("Comment (optional)").fill("Careful delivery");
  await page.screenshot({ path: info.outputPath("rating.png"), fullPage: true });
  await page.getByRole("button", { name: "Submit rating" }).click();
  await expect(page.getByRole("heading", { name: "Your delivery rating" })).toBeVisible();
  await expect(page.locator(".rating-comment")).toHaveText("Careful delivery");
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("button", { name: "Rate delivery" })).toHaveCount(0);
  await ratings.toHaveBodies([{ stars: 4, comment: "Careful delivery" }]);
});

test("delivered without canRate does not offer a rating", async ({ page, api }) => {
  api.set({ [detailPath]: { json: { ...original, currentStatus: "delivered" } } });
  await page.goto("/member/bookings/action-order");
  await expect(page.getByRole("heading", { name: "REF-ACTION" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rate delivery" })).toHaveCount(0);
});

test("uncertain cancellation blocks a second write and reconciles from a fresh read", async ({
  page,
  api,
}) => {
  let current = { ...original };
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({
    [detailPath]: () => ({ json: current }),
    "PATCH /api/customer/bookings/action-order/cancel": () => {
      current = { ...current, currentStatus: "cancelled" };
      return { status: 503, json: { message: "Lost response" } };
    },
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("may have been saved");
  await expect(dialog.getByRole("button", { name: "Confirm cancellation" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Refresh order status" }).click();
  await expect(page.getByRole("status")).toContainText("Booking cancelled.");
  await cancels.toHaveCount(1);
});
