import { test, expect } from "@playwright/test";
const order = {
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
};
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-guide",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false } }),
  );
});
const signInAs = (context: import("@playwright/test").BrowserContext, value: string) =>
  context.addCookies([
    {
      name: "renier-session-dev",
      value,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
test("a new member sees the guide once and finishing it is saved on the account", async ({
  page,
  context,
}, info) => {
  await signInAs(context, `fixture-onboarding-${info.project.name}`);
  let completions = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/customer/me/onboarding/complete")) completions++;
  });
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
  expect(completions).toBe(1);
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
}, info) => {
  await signInAs(context, `fixture-onboarding-fail-${info.project.name}`);
  await page.route("**/api/customer/me/onboarding/complete", (route) =>
    route.fulfill({ status: 503, json: { message: "The service is unavailable." } }),
  );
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
}, info) => {
  let reads = 0,
    denied = false;
  await page.route("**/api/customer/bookings/offline-order", (route) => {
    reads++;
    return route.fulfill(
      denied ? { status: 404, json: { message: "Booking not found" } } : { json: order },
    );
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
  const before = reads;
  await context.setOffline(false);
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect.poll(() => reads).toBeGreaterThan(before);
  await expect(page.getByRole("button", { name: "Cancel booking", exact: true })).toBeVisible();
  denied = true;
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.getByText("Loaded pickup")).toHaveCount(0);
  await expect(page.getByText("Booking not found", { exact: false })).toBeVisible();
});
test("offline profile submission sends nothing and reconnect does not replay it", async ({
  page,
  context,
}) => {
  let writes = 0;
  await page.route("**/api/customer/me/profile", (route) => {
    writes++;
    return route.fulfill({ json: {} });
  });
  await page.goto("/member/profile");
  await page.getByLabel("Full name", { exact: true }).fill("Changed name");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByText("You are offline. Reconnect before submitting this change.", { exact: true }),
  ).toBeVisible();
  expect(writes).toBe(0);
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
  expect(writes).toBe(0);
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Changed name");
});
