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
  await expect(
    page.getByRole("heading", { name: "How to book and track a delivery" }),
  ).toBeFocused();
  await expect(page.getByRole("heading", { name: "Prepare your delivery" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review before booking" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Follow your order" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("guide.png"), fullPage: true });
  await page.getByRole("button", { name: "Go to Home", exact: true }).click();
  await expect(page).toHaveURL(/\/member$/);
  await expect(page.getByRole("link", { name: "How to book and track a delivery" })).toHaveCount(0);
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
  await expect(
    page.getByText("We could not save that you have read this guide.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Continue without saving" }).click();
  await expect(page).toHaveURL(/\/member\?onboarding=later$/);
  await expect(page.getByRole("link", { name: "How to book and track a delivery" })).toBeVisible();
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
  await page.getByRole("button", { name: "Continue to your page" }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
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
  await page.goto("/member/bookings/offline-order");
  await expect(page.getByText("Loaded pickup")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("You are offline.", { exact: false })).toBeVisible();
  await expect(page.getByText("Read-only details last loaded", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toHaveCount(0);
  await expect(page.getByText("Loaded pickup")).toBeVisible();
  await page.screenshot({ path: info.outputPath("offline-detail.png"), fullPage: true });
  const before = reads.count;
  await context.setOffline(false);
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect.poll(() => reads.count).toBeGreaterThan(before);
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toBeVisible();
  denied = true;
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.getByText("Loaded pickup")).toHaveCount(0);
  await expect(page.getByText("Booking not found", { exact: false })).toBeVisible();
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
