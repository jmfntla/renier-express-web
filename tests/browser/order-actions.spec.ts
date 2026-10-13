import { test, expect } from "@playwright/test";

const original = {
  id: "action-order",
  referenceCode: "REF-ACTION",
  currentStatus: "confirmed",
  recipientName: "Test Recipient",
  recipientContact: "09123456789",
  pickupAddress: "Test pickup",
  dropoffAddress: "Test delivery",
  preferredPickupDate: "2099-10-01",
  preferredDeliveryDate: "2099-10-02",
  createdAt: "2026-09-01T00:00:00Z",
  itemDescription: "Test parcel",
  history: [],
  canRate: false,
  rating: null,
};
const nextDate = "2099-10-15";

test("cancellation supports keyboard navigation and cannot close while the request is pending", async ({
  page,
}) => {
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: original }),
  );
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  await page.route("**/api/customer/bookings/action-order/cancel", async (route) => {
    writes++;
    await held;
    await route.fulfill({
      status: 409,
      json: { message: "Order changed. Refresh before trying again." },
    });
  });
  await page.goto("/member/bookings/action-order");
  const trigger = page.getByRole("button", { name: "Cancel booking", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Cancel this booking?" });
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Confirm cancellation" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(writes).toBe(0);
  await page.keyboard.press("Enter");
  try {
    await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
    await expect.poll(() => writes).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
    release();
    await expect(dialog.getByRole("alert")).toContainText("Order changed");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    expect(writes).toBe(1);
  } finally {
    release();
  }
});
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-actions",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
});

test("cancellation requires confirmation and refreshes the returned status", async ({ page }) => {
  let current = { ...original };
  let writes = 0;
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: current }),
  );
  await page.route("**/api/customer/bookings/action-order/cancel", (route) => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({});
    current = { ...current, currentStatus: "cancelled" };
    return route.fulfill({ json: { id: current.id, currentStatus: current.currentStatus } });
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  expect(writes).toBe(0);
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByRole("status")).toContainText("Booking cancelled.");
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  expect(writes).toBe(1);
});

test("fresh status prevents cancellation when the rider has already started", async ({ page }) => {
  let current = { ...original };
  let writes = 0;
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: current }),
  );
  await page.route("**/api/customer/bookings/action-order/cancel", (route) => {
    writes++;
    return route.fulfill({ json: {} });
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  current = { ...current, currentStatus: "out_for_delivery" };
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("no longer available");
  expect(writes).toBe(0);
});

test("reschedule moves delivery, preserves a valid pickup, checks capacity and shows server-confirmed dates", async ({
  page,
}, info) => {
  let current = { ...original };
  let remaining = 0;
  let writes = 0;
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: current }),
  );
  await page.route("**/api/customer/ai/capacity/*", (route) =>
    route.fulfill({
      json: {
        date: nextDate,
        remainingCapacity: remaining,
        totalCapacity: 10,
        usedCapacity: 10 - remaining,
        source: "test",
      },
    }),
  );
  await page.route("**/api/customer/bookings/action-order/reschedule", (route) => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({ newDate: nextDate });
    current = { ...current, preferredDeliveryDate: nextDate };
    return route.fulfill({ json: current });
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Pickup stays on its current date");
  await page.getByLabel("New delivery date").fill(nextDate);
  await expect(page.getByRole("dialog")).toContainText("Pickup stays on 2099-10-01.");
  await page.getByRole("button", { name: "Confirm reschedule" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("no available capacity");
  expect(writes).toBe(0);
  await page.screenshot({ path: info.outputPath("reschedule.png"), fullPage: true });
  remaining = 2;
  await page.getByRole("button", { name: "Confirm reschedule" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Delivery rescheduled. Pickup is scheduled for 2099-10-01.",
  );
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("main")).toContainText(nextDate);
  await expect(page.getByRole("main")).toContainText("2099-10-01");
  expect(writes).toBe(1);
});

test("rating uses server eligibility, submits once and displays the saved feedback", async ({
  page,
}, info) => {
  const rating = {
    id: "rating-1",
    orderId: original.id,
    stars: 4,
    comment: "Careful delivery",
    createdAt: "2026-09-07T00:00:00Z",
  };
  let current: object = { ...original, currentStatus: "delivered", canRate: true };
  let writes = 0;
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: current }),
  );
  await page.route("**/api/customer/bookings/action-order/rating", async (route) => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({ stars: 4, comment: "Careful delivery" });
    current = { ...current, canRate: false, rating };
    await route.fulfill({ json: rating });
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
  expect(writes).toBe(1);
});

test("delivered without canRate does not offer a rating", async ({ page }) => {
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: { ...original, currentStatus: "delivered" } }),
  );
  await page.goto("/member/bookings/action-order");
  await expect(page.getByRole("heading", { name: "REF-ACTION" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rate delivery" })).toHaveCount(0);
});

test("uncertain cancellation blocks a second write and reconciles from a fresh read", async ({
  page,
}) => {
  let current = { ...original };
  let writes = 0;
  await page.route("**/api/customer/bookings/action-order", (route) =>
    route.fulfill({ json: current }),
  );
  await page.route("**/api/customer/bookings/action-order/cancel", (route) => {
    writes++;
    current = { ...current, currentStatus: "cancelled" };
    return route.fulfill({ status: 503, json: { message: "Lost response" } });
  });
  await page.goto("/member/bookings/action-order");
  await page.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("may have been saved");
  await expect(dialog.getByRole("button", { name: "Confirm cancellation" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Refresh order status" }).click();
  await expect(page.getByRole("status")).toContainText("Booking cancelled.");
  expect(writes).toBe(1);
});
