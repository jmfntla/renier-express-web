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

test("profile save cancels a delayed photo refresh before it can restore stale data", async ({
  page,
  api,
}) => {
  api.set({ "GET /api/customer/bookings": unavailable });
  await page.goto("/member/profile");
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview.locator("img")).toBeVisible();
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  let updated = false;
  const updatedProfile = factories.profile({ ...profile, fullName: "Updated Member" });
  // Page routes run before the context's API answers; the held read must be abortable.
  await page.route("**/api/auth/session", async (route) => {
    if (!updated) {
      started = true;
      await held;
      await route.fulfill({ json: { profile } }).catch(() => {}); // The old request should be aborted.
    } else {
      await route.fulfill({ json: { profile: updatedProfile } });
    }
  });
  api.set({
    "PATCH /api/customer/me/profile": () => {
      updated = true;
      return { json: updatedProfile };
    },
  });
  try {
    const aborted = page.waitForEvent("requestfailed", (request) =>
      request.url().endsWith("/api/auth/session"),
    );
    await overview.getByRole("button", { name: "Refresh profile photo" }).click();
    await expect.poll(() => started).toBe(true);
    await page.getByLabel("Full name", { exact: true }).fill("Updated Member");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await aborted;
    await expect(overview.getByRole("heading", { name: "Updated Member" })).toBeVisible();
    release();
    await expect(page.getByText("Profile updated.", { exact: true })).toBeVisible();
    await expect(overview.getByRole("heading", { name: "Updated Member" })).toBeVisible();
    await expect(overview.getByRole("button", { name: "Refresh profile photo" })).toBeEnabled();
    await expect(
      page.getByText("Your profile photo could not be refreshed. Try again."),
    ).toHaveCount(0);
  } finally {
    release();
  }
});

test("profile shows membership date and order counts from the recent orders", async ({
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
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview).toContainText("Member since September 1, 2026");
  await expect(overview.locator("img")).toBeVisible();
  await expect(overview.getByRole("link", { name: "Total orders: 350" })).toBeVisible();
  await expect(overview.getByRole("link", { name: "Ongoing orders: 2" })).toBeVisible();
  await expect(overview.getByRole("link", { name: "Cancelled orders: 1" })).toBeVisible();
  await expect(overview.getByRole("link", { name: "Delivered orders: 2" })).toHaveAttribute(
    "href",
    "/member/orders?view=delivered",
  );
  await expect(overview).toContainText("Counts by status cover your 200 most recent orders.");
  await reads.toHaveCount(1);
  expect(new URL(reads.requests[0].url()).search).toBe("?limit=200&offset=0");
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("profile-overview.png"), fullPage: true });
});

test("expired avatar falls back to initials and refreshes from the session", async ({
  page,
  context,
  api,
  guards,
}) => {
  // The expired photo link answers 403 on purpose.
  guards.allowConsoleError(/Failed to load resource.*403.*media\.example\.invalid\/avatar\.svg/);
  let refreshed = false;
  api.set({
    "GET /api/auth/session": () => ({
      json: {
        profile: factories.profile({
          ...profile,
          avatarUrl: `https://media.example.invalid/avatar.svg?version=${refreshed ? 2 : 1}`,
        }),
      },
    }),
    "GET /api/customer/bookings": unavailable,
  });
  await context.route("https://media.example.invalid/avatar.svg?version=1", (route) =>
    route.fulfill({ status: 403, body: "Expired" }),
  );
  await page.goto("/member/profile");
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview.locator(".member-avatar")).toHaveText("TM");
  await expect(overview.getByRole("alert")).toContainText("Order statistics could not");
  refreshed = true;
  await overview.getByRole("button", { name: "Refresh profile photo" }).click();
  await expect(overview.locator("img")).toHaveAttribute(
    "src",
    "https://media.example.invalid/avatar.svg?version=2",
  );
  await expect(page.getByRole("banner").locator(".member-avatar img")).toHaveAttribute(
    "src",
    "https://media.example.invalid/avatar.svg?version=2",
  );
});
