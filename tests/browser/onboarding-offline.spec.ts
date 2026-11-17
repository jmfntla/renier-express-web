import { test, expect, expectRequests, factories, signInAs } from "./support";

const order = factories.orderDetailOf({
  id: "offline-order",
  referenceCode: "RE-OFFLINE",
  currentStatus: "confirmed",
  recipientName: "Recipient",
  recipientContact: "09123456789",
  pickupAddress: "Loaded pickup",
  dropoffAddress: "Loaded delivery",
  preferredPickupDate: "2030-10-01",
  preferredDeliveryDate: "2030-10-02",
  createdAt: "2030-10-01T08:00:00Z",
  itemDescription: "Parcel",
  history: [],
});

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

const sameDayEnabled = process.env.TEST_INTRADAY_V1 !== "false";

// Going offline makes Next.js route prefetches for the page's links fail.
const OFFLINE_PREFETCH = /^Failed to load resource: .*\(http:\/\/localhost:3002\/\S*[?&]_rsc=/;

test("a new member sees the guide once and finishing it is saved on the account", async ({
  page,
  context,
}, info) => {
  await signInAs(context, "onboarding");
  // Answered by the fixture backend, which then reports the guide as done.
  const completions = expectRequests(page, "POST", "/api/customer/me/onboarding/complete");
  await page.goto("/member");
  await expect(page).toHaveURL(/\/member\/onboarding$/);
  await expect(page.getByRole("heading", { name: "You're verified, Test." })).toBeFocused();
  await expect(page.getByRole("button", { name: "Book a delivery" })).toBeVisible();
  // Both actions come before the content, so skipping needs no scroll.
  const skip = await page.getByRole("button", { name: "Go to Home", exact: true }).boundingBox();
  const content = await page.getByRole("heading", { name: "Booking in 4 steps" }).boundingBox();
  expect(skip!.y).toBeLessThan(content!.y);
  const steps = page.getByRole("region", { name: "Booking in 4 steps" }).getByRole("listitem");
  await expect(steps).toHaveText([/^Addresses\./, /^Parcel\./, /^Schedule\./, /^Review\./]);
  const facts = page.getByRole("region", { name: "Good to know" }).getByRole("listitem");
  // Same-day pickup is listed only while same-day booking is turned on.
  const sameDay = sameDayEnabled ? [/^Same-day pickup\./] : [];
  await expect(facts).toHaveText([
    /^Saved addresses\./,
    ...sameDay,
    /^Delivery window\./,
    /^Live map\./,
    /^Updates\./,
  ]);
  await page.screenshot({ path: info.outputPath("guide.png"), fullPage: true });
  await page.getByRole("button", { name: "Go to Home", exact: true }).click();
  await expect(page).toHaveURL(/\/member$/);
  await expect(page.getByRole("link", { name: "How booking works" })).toHaveCount(0);
  await completions.toHaveCount(1);
  // The flag lives on the account, so a later visit goes straight to Home.
  await page.goto("/member");
  await expect(page).toHaveURL(/\/member$/);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.includes("onboarding")),
    ),
  ).toEqual([]);
});
test("if saving the guide fails, the member can continue and open it again later", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context, "onboarding");
  api.set({
    "POST /api/customer/me/onboarding/complete": {
      status: 503,
      json: { message: "The service is unavailable." },
    },
  });
  await page.goto("/member");
  await expect(page).toHaveURL(/\/member\/onboarding$/);
  await page.getByRole("button", { name: "Go to Home", exact: true }).click();
  await expect(page.getByText("We couldn't save that you've seen this guide.")).toBeVisible();
  // Try again repeats the save; it fails again here, and nothing else is offered twice.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Go to Home" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Continue without saving" })).toBeVisible();
  await page.getByRole("link", { name: "Continue without saving" }).click();
  await expect(page).toHaveURL(/\/member\?onboarding=later$/);
  await expect(page.getByRole("link", { name: "How booking works" })).toBeVisible();
});
test("a member who already finished the guide keeps a safe return destination", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Blocked");
    };
  });
  await page.goto("/member/onboarding?returnTo=%2Fmember%2Forders");
  await page.getByRole("button", { name: "Continue to Orders" }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await page.goto("/member/onboarding?returnTo=%2Fmember%2Fsaved-addresses");
  await page.getByRole("button", { name: "Continue to Saved addresses" }).click();
  await expect(page).toHaveURL(/\/member\/saved-addresses$/);
  await page.goto("/member/onboarding?returnTo=https%3A%2F%2Fexample.invalid");
  await page.getByRole("button", { name: "Go to Home", exact: true }).click();
  await expect(page).toHaveURL(/\/member$/);
});
test("offline detail is read-only, reconnect refreshes, and access denial never restores cached data", async ({
  page,
  context,
  api,
  guards,
}, info) => {
  guards.allowConsoleError(OFFLINE_PREFETCH);
  let denied = false;
  const reads = expectRequests(page, "GET", "/api/customer/bookings/offline-order");
  api.set({
    "GET /api/customer/bookings/offline-order": () =>
      denied ? { status: 404, json: { message: "Booking not found" } } : { json: order },
  });
  await page.clock.install();
  await page.goto("/member/bookings/offline-order");
  await expect(page.getByText("Loaded pickup")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("You're offline.", { exact: false }).first()).toBeVisible();
  // Read-only while offline: the action is disabled, the details stay.
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toBeDisabled();
  await expect(page.getByText("Loaded pickup")).toBeVisible();
  await page.screenshot({ path: info.outputPath("offline-detail.png"), fullPage: true });
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toBeEnabled();
  denied = true;
  await page.clock.fastForward(31000);
  await expect(page.getByText("Loaded pickup")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Order not found" })).toBeVisible();
  expect(reads.count).toBeGreaterThan(1);
});
test("offline profile submission sends nothing and reconnect does not replay it", async ({
  page,
  context,
  guards,
}) => {
  guards.allowConsoleError(OFFLINE_PREFETCH);
  const writes = expectRequests(page, "PATCH", "/api/customer/me/profile");
  await page.goto("/member/profile");
  await page.getByLabel("Full name", { exact: true }).fill("Changed name");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByText("You are offline. Reconnect before submitting this change.", { exact: true }),
  ).toBeVisible();
  expect(writes.count).toBe(0);
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
  expect(writes.count).toBe(0);
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Changed name");
});
