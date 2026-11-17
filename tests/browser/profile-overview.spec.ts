import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
} from "./support";

type Profile = Awaited<ReturnType<typeof signInAs>>;
let profile: Profile;
const unavailable = { status: 503, json: { message: "Unavailable" } };

test.beforeEach(async ({ context, api, guards }) => {
  profile = await signInAs(context, "approved", {
    profile: { avatarUrl: "https://media.example.invalid/avatar.svg?version=1" },
  });
  // Signed photo links point at the media host; the test answers them.
  guards.allowHost("media.example.invalid");
  api.set({ "GET /api/auth/session": { json: { profile } } });
  await context.route("https://media.example.invalid/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#FADBDD"/></svg>',
    }),
  );
});

test("profile shows the app's three order counts, without a member-since date", async ({
  page,
  api,
}, info) => {
  const statuses = [
    "confirmed",
    "failed_attempt",
    "delivered",
    "delivered",
    "cancelled",
    "returned_to_sender",
  ];
  const reads = expectRequests(page, "GET", "/api/customer/bookings");
  api.set({
    "GET /api/customer/bookings": {
      json: factories.ordersPage(
        statuses.map((currentStatus, index) =>
          factories.orderSummaryOf({
            id: `o-${index}`,
            referenceCode: "REF",
            recipientName: "Recipient",
            pickupAddress: "Pickup",
            dropoffAddress: "Delivery",
            currentStatus,
          }),
        ),
        { total: 350, hasMore: true },
      ),
    },
  });
  await page.goto("/member/profile");
  const details = page.getByRole("region", { name: "Your details" });
  await expect(details.locator("img")).toBeVisible();
  await expect(details).toContainText("Verified DCPH member");
  await expect(page.getByText(/Member since/)).toHaveCount(0);
  const stats = page.getByRole("region", { name: "Your orders" });
  // Total is every order; Completed and Active group the recent ones.
  await expect(stats.getByRole("definition")).toHaveText(["350", "2", "2"]);
  await expect(stats.getByRole("term")).toHaveText(["Total bookings", "Completed", "Active"]);
  await expect(stats.getByRole("link")).toHaveCount(0);
  await expect(stats).toContainText(
    "Completed and Active are counted from your 200 most recent orders.",
  );
  await reads.toHaveCount(1);
  expect(new URL(reads.requests[0].url()).search).toBe("?limit=200&offset=0");
  // No links that repeat the navbar, and no Refresh photo.
  await expect(page.getByRole("main").getByRole("link", { name: "Saved addresses" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: /Refresh/ })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("profile.png"), fullPage: true });
});

test("an expired avatar falls back to initials, and a failed order count offers Try again", async ({
  page,
  context,
  api,
  guards,
}) => {
  // The expired photo link answers 403 on purpose.
  guards.allowConsoleError(/Failed to load resource.*403.*media\.example\.invalid\/avatar\.svg/);
  api.set({ "GET /api/customer/bookings": unavailable });
  await context.route("https://media.example.invalid/avatar.svg?version=1", (route) =>
    route.fulfill({ status: 403, body: "Expired" }),
  );
  await page.goto("/member/profile");
  const details = page.getByRole("region", { name: "Your details" });
  await expect(details.locator(".member-avatar")).toHaveText("TM");
  const stats = page.getByRole("region", { name: "Your orders" });
  await expect(stats.getByRole("alert")).toContainText("Unavailable");
  api.set({ "GET /api/customer/bookings": { json: factories.ordersPage([]) } });
  await stats.getByRole("button", { name: "Try again" }).click();
  await expect(stats.getByRole("definition")).toHaveText(["0", "0", "0"]);
});

test("a pending member gets the same page without order counts", async ({ page, context }) => {
  await signInAs(context, "pending");
  await page.goto("/member/profile");
  await expect(page.getByRole("heading", { name: "Profile", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account pending verification" })).toBeVisible();
  await expect(page.getByText("Booking access unlocks after admin approval.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Your orders" })).toHaveCount(0);
  const account = page.getByRole("region", { name: "Your account" });
  await expect(account.getByRole("button", { name: "Download my data" })).toBeVisible();
  await expect(account.getByRole("link", { name: "Delete account" })).toHaveAttribute(
    "href",
    "/member/delete-account",
  );
  await expect(page.getByRole("region", { name: "Sign-in and security" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
});

test("the old notification settings and confirm email addresses open Profile", async ({
  page,
  context,
}) => {
  await page.goto("/member/notification-preferences");
  await expect(page).toHaveURL(/\/member\/profile#notifications$/);
  await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
  await signInAs(context, "unconfirmed");
  await page.goto("/member/confirm-email");
  await expect(page).toHaveURL(/\/member\/profile#confirm-email$/);
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
});
