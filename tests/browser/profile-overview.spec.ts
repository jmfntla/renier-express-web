import { test, expect } from "@playwright/test";
const profile = {
  id: "fixture-profile",
  fullName: "Test Member",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01T00:00:00Z",
  avatarUrl: "https://media.example.invalid/avatar.svg?version=1",
};

test("profile save cancels a delayed photo refresh before it can restore stale data", async ({
  page,
}) => {
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page.goto("/member/profile");
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview.locator("img")).toBeVisible();
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  let updated = false;
  await page.route("**/api/auth/session", async (route) => {
    if (!updated) {
      started = true;
      await held;
      await route.fulfill({ json: { profile } }).catch(() => {}); // The old request should be aborted.
    } else {
      await route.fulfill({ json: { profile: { ...profile, fullName: "Updated Member" } } });
    }
  });
  await page.route("**/api/customer/me/profile", (route) => {
    updated = true;
    return route.fulfill({ json: { ...profile, fullName: "Updated Member" } });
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
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-profile",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { profile } }));
  await page.route("https://media.example.invalid/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#fad bdd"/></svg>'.replace(
        "#fad bdd",
        "#FADBDD",
      ),
    }),
  );
});
test("profile shows membership date and real server totals only when enabled", async ({
  page,
}, info) => {
  let reads = 0;
  await page.route("**/api/customer/bookings/summary", (route) => {
    reads++;
    return route.fulfill({
      json: {
        total: 350,
        active: 200,
        completed: 100,
        cancelled: 40,
        returnedToSender: 10,
        needsAttention: 5,
      },
    });
  });
  await page.goto("/member/profile");
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview).toContainText("Member since September 1, 2026");
  await expect(overview.locator("img")).toBeVisible();
  if (process.env.TEST_QUERY_V1 === "false") {
    await expect(overview.getByRole("link", { name: "Total orders: 350" })).toHaveCount(0);
    expect(reads).toBe(0);
  } else {
    await expect(overview.getByRole("link", { name: "Total orders: 350" })).toBeVisible();
    await expect(overview.getByRole("link", { name: "Delivered orders: 100" })).toHaveAttribute(
      "href",
      "/member/orders?view=delivered",
    );
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("profile-overview.png"), fullPage: true });
});
test("expired avatar falls back to initials and refreshes from the session", async ({ page }) => {
  let refreshed = false;
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        profile: {
          ...profile,
          avatarUrl: `https://media.example.invalid/avatar.svg?version=${refreshed ? 2 : 1}`,
        },
      },
    }),
  );
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page.route("https://media.example.invalid/avatar.svg?version=1", (route) =>
    route.fulfill({ status: 403, body: "Expired" }),
  );
  await page.goto("/member/profile");
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview.locator(".member-avatar")).toHaveText("TM");
  if (process.env.TEST_QUERY_V1 !== "false")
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
