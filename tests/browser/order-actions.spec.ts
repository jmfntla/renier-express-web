import {
  test,
  expect,
  expectRequests,
  factories,
  pressEnterOn,
  signInAs,
  tab,
  expectNoHorizontalScroll,
} from "./support";
import { addDays, longDate, manilaToday, shortDate } from "@/lib/format";

// Dates relative to today: the reschedule dialog accepts today to 60 days ahead.
const today = manilaToday();
const pickupDate = addDays(today, 3);
const deliveryDate = addDays(today, 4);
const nextDate = addDays(today, 10);
const original = factories.orderDetailOf({
  id: "action-order",
  referenceCode: "REF-ACTION",
  recipientName: "Maria Santos",
  currentStatus: "confirmed",
  preferredPickupDate: pickupDate,
  preferredDeliveryDate: deliveryDate,
  canRate: false,
  rating: null,
});
const detailPath = "GET /api/customer/bookings/action-order";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/bookings/:id/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
});

test("cancellation asks first, keeps focus safe, and cannot close while the request is pending", async ({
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
  await pressEnterOn(trigger);
  const dialog = page.getByRole("alertdialog", { name: "Cancel booking?" });
  await expect(dialog).toContainText("Cancel REF-ACTION to Maria Santos? This can't be undone.");
  await expect(dialog.getByRole("button", { name: "Keep booking" })).toBeFocused();
  await tab(page);
  await expect(dialog.getByRole("button", { name: "Cancel booking" })).toBeFocused();
  await tab(page, { shift: true });
  await expect(dialog.getByRole("button", { name: "Keep booking" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(cancels.count).toBe(0);
  await page.keyboard.press("Enter");
  try {
    await dialog.getByRole("button", { name: "Cancel booking" }).click();
    await cancels.toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Keep booking" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Cancelling…" })).toBeDisabled();
    release();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Order changed");
    await expect(trigger).toBeFocused();
    await cancels.toHaveCount(1);
  } finally {
    release();
  }
});

test("cancelling shows Cancelled, focuses the heading and offers Book a delivery", async ({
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
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Keep booking" }).click();
  expect(cancels.count).toBe(0);
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Booking cancelled." })).toBeVisible();
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Cancelled");
  await expect(heading).toBeFocused();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Book a delivery" })).toHaveAttribute(
    "href",
    "/member/bookings/new",
  );
  await cancels.toHaveBodies([{}]);
});

test("a fresh read stops cancelling once the rider has started", async ({ page, api }) => {
  let current = { ...original };
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({ [detailPath]: () => ({ json: current }) });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  current = { ...current, currentStatus: "out_for_pickup" };
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "This booking can no longer be cancelled. It is now out for pickup.",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Out for pickup");
  expect(cancels.count).toBe(0);
});

test("reschedule prefills the next day, checks capacity, keeps the pickup and names the date", async ({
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
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({
        date: params.date,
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
  await page.getByRole("button", { name: "Change date", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a new delivery date" });
  const field = dialog.getByLabel("New delivery date");
  await expect(field).toHaveValue(addDays(deliveryDate, 1));
  await expect(dialog).toContainText(`Pickup stays on ${longDate(pickupDate)}.`);
  await expect(dialog).toContainText("Fully booked. Choose another date.");
  await expect(dialog.getByRole("button", { name: /^Move delivery to/ })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("reschedule.png"), fullPage: true });
  remaining = 2;
  await field.fill(nextDate);
  await expect(dialog).toContainText(`Space available on ${shortDate(nextDate)}.`);
  expect(reschedules.count).toBe(0);
  await dialog.getByRole("button", { name: `Move delivery to ${shortDate(nextDate)}` }).click();
  await expect(
    page.getByRole("status").filter({ hasText: `Delivery moved to ${longDate(nextDate)}.` }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.getByRole("main")).toContainText(longDate(nextDate));
  await reschedules.toHaveBodies([{ newDate: nextDate }]);
});

test("a failed attempt leads with Choose a new date, and ?action=reschedule opens it", async ({
  page,
  api,
}) => {
  api.set({
    [detailPath]: { json: { ...original, currentStatus: "failed_attempt" } },
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date }),
    }),
  });
  await page.goto("/member/bookings/action-order?action=reschedule");
  const dialog = page.getByRole("dialog", { name: "Choose a new delivery date" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("The parcel is already picked up");
  await dialog.getByRole("button", { name: "Keep current date" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/member\/bookings\/action-order$/);
  // The primary action for a failed attempt.
  await expect(page.locator(".status-actions .button").first()).toHaveText("Choose a new date");
  await expect(page.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
});

test("rating is inline, needs a star, submits once and shows the saved rating", async ({
  page,
  api,
}, info) => {
  const rating = factories.rating({ orderId: original.id, stars: 4, comment: "Careful delivery" });
  let current = { ...original, currentStatus: "delivered", canRate: true };
  const ratings = expectRequests(page, "POST", "/api/customer/bookings/action-order/rating");
  api.set({
    [detailPath]: () => ({ json: current }),
    "POST /api/customer/bookings/action-order/rating": () => {
      current = { ...current, canRate: false, rating };
      return { json: rating };
    },
  });
  await page.goto("/member/bookings/action-order?action=rate");
  await expect(page.getByRole("radio", { name: "1 of 5 stars" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  const submit = page.getByRole("button", { name: "Submit rating" });
  await expect(submit).toBeDisabled();
  await page.getByRole("radio", { name: "4 of 5 stars" }).check();
  await page.getByLabel("Comment (optional)").fill("Careful delivery");
  await page.screenshot({ path: info.outputPath("rating.png"), fullPage: true });
  await submit.click();
  await expect(page.getByText("You rated this")).toBeVisible();
  await expect(page.locator(".rating-comment")).toHaveText("Careful delivery");
  await expect(page.locator("#rating-summary")).toBeFocused();
  await expect(page.getByRole("button", { name: "Submit rating" })).toHaveCount(0);
  await ratings.toHaveBodies([{ stars: 4, comment: "Careful delivery" }]);
});

test("delivered without canRate offers no rating and no primary action", async ({ page, api }) => {
  api.set({ [detailPath]: { json: { ...original, currentStatus: "delivered" } } });
  await page.goto("/member/bookings/action-order");
  await expect(page.getByRole("heading", { name: "Delivered", level: 1 })).toBeVisible();
  await expect(page.getByText("REF-ACTION")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("an unknown cancel result is read back, never resent", async ({ page, api }) => {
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
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  // The read after the lost response shows the cancellation happened.
  await expect(page.getByRole("status").filter({ hasText: "Booking cancelled." })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cancelled");
  await cancels.toHaveCount(1);
});

test("an unknown cancel result that did not happen says so and keeps the order as it is", async ({
  page,
  api,
}) => {
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({
    [detailPath]: { json: original },
    "PATCH /api/customer/bookings/action-order/cancel": {
      status: 503,
      json: { message: "Lost response" },
    },
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "We couldn't confirm whether this went through.",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirmed");
  await cancels.toHaveCount(1);
});

for (const colorScheme of ["light", "dark"] as const)
  for (const status of [
    "order_placed",
    "confirmed",
    "batched",
    "assigned",
    "picked_up",
    "cancelled",
  ])
    test(`cancellation eligibility for ${status} in ${colorScheme} theme`, async ({
      page,
      api,
    }, info) => {
      if (info.project.name === "mobile") {
        await page.setViewportSize({ width: 375, height: 812 });
      }
      await page.emulateMedia({ colorScheme });
      api.set({ [detailPath]: { json: { ...original, currentStatus: status } } });
      await page.goto("/member/bookings/action-order");
      const cancel = page.getByRole("button", { name: "Cancel booking", exact: true });
      const note = page.locator(".status-actions p").filter({
        hasText: "This booking can no longer be cancelled because it is assigned to a batch.",
      });
      const cancellable = status === "order_placed" || status === "confirmed";
      const closedByBatch = status === "batched" || status === "assigned";
      await expect(cancel).toHaveCount(cancellable ? 1 : 0);
      await expect(note).toHaveCount(closedByBatch ? 1 : 0);
      if (closedByBatch) {
        await expect(note).toHaveText(
          "This booking can no longer be cancelled because it is assigned to a batch. Contact support",
        );
        await expect(
          note.getByRole("link", { name: "Contact support", exact: true }),
        ).toHaveAttribute("href", "/contact-support");
      }
      await expect(page.getByRole("button", { name: "Change date", exact: true })).toHaveCount(
        ["confirmed", "batched", "assigned"].includes(status) ? 1 : 0,
      );
      await expect(
        page.getByRole("main").getByRole("link", { name: "Book a delivery", exact: true }),
      ).toHaveCount(status === "cancelled" ? 1 : 0);
      await expectNoHorizontalScroll(page);
    });

test("a fresh read stops cancelling when a confirmed booking is batched", async ({ page, api }) => {
  let current = { ...original };
  const cancels = expectRequests(page, "PATCH", "/api/customer/bookings/action-order/cancel");
  api.set({ [detailPath]: () => ({ json: current }) });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  current = { ...current, currentStatus: "batched" };
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "This booking can no longer be cancelled. It is now batched.",
  );
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  await expect(page.locator(".status-actions")).toContainText(
    "This booking can no longer be cancelled because it is assigned to a batch.",
  );
  expect(cancels.count).toBe(0);
});
