import { test, expect } from "@playwright/test";

const order = {
  id: "order-1",
  referenceCode: "REF-001",
  currentStatus: "failed_attempt",
  recipientName: "Test Recipient",
  pickupAddress: "Test pickup",
  dropoffAddress: "Test delivery address",
  preferredPickupDate: "2026-10-01",
  preferredDeliveryDate: "2026-10-02",
  createdAt: "2026-09-01T00:00:00Z",
};

test("orders table keeps dates and keyboard access at narrow widths with long content", async ({
  page,
}, info) => {
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...order,
            recipientName: "Maria Test Recipient with a long family name",
            dropoffAddress:
              "Building 24, Floor 15, Unit 1509, A very long delivery address with additional directions",
          },
        ],
        total: 1,
        limit: 20,
        offset: 0,
        hasMore: false,
      },
    }),
  );
  await page.goto("/member/orders");
  const table = page.getByRole("table", { name: "Orders", exact: true });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Order",
    "Recipient / delivery address",
    "Delivery date",
    "Status",
  ]);
  await expect(table.getByRole("link", { name: "REF-001" })).toHaveAttribute(
    "href",
    "/member/bookings/order-1",
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: info.outputPath("orders-table-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(table.getByText("2026-10-02")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const scroll = page.getByRole("group", { name: "Orders: scrollable table" });
  await scroll.focus();
  await expect(scroll).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await page.keyboard.press("Tab");
  await expect(table.getByRole("link", { name: "REF-001" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("orders-table-narrow.png"), fullPage: true });
});
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-member",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 225 } }),
  );
});

test("home shows server totals and separately requests active and recent previews", async ({
  page,
}, info) => {
  const views = new Set<string>();
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({
      json: {
        total: 280,
        active: 220,
        completed: 20,
        cancelled: 20,
        returnedToSender: 20,
        needsAttention: 20,
      },
    }),
  );
  await page.route("**/api/customer/bookings?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    views.add(query.get("view")!);
    return route.fulfill({
      json: { items: [order], total: 220, limit: 3, offset: 0, hasMore: true },
    });
  });
  await page.goto("/member");
  await expect(page.getByRole("link", { name: "Total orders 280" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Notifications, 225 unread" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Ongoing orders" })).toContainText(
    "failed attempt",
  );
  await expect(page.getByRole("region", { name: "Recent orders" })).toContainText("REF-001");
  expect([...views].sort()).toEqual(["active", "all"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("dashboard.png"), fullPage: true });
});

test("filters and search survive URL navigation and reset or clamp pagination", async ({
  page,
}, info) => {
  await page.route("**/api/customer/bookings?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const offset = Number(query.get("offset"));
    return route.fulfill({
      json: {
        items:
          offset >= 25
            ? []
            : [
                {
                  ...order,
                  currentStatus: query.get("view") === "delivered" ? "delivered" : "failed_attempt",
                },
              ],
        total: 25,
        limit: 20,
        offset,
        hasMore: offset === 0,
      },
    });
  });
  await page.goto("/member/orders?view=active&search=pickup&offset=200");
  await expect(page).toHaveURL(/offset=20(?:&|$)/);
  await expect(page.getByRole("button", { name: "Active", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Delivered", exact: true }).click();
  await expect(page).toHaveURL(/offset=0&view=delivered/);
  await page.getByRole("searchbox", { name: "Search orders" }).fill("Test pickup");
  await expect(page).toHaveURL(/search=Test\+pickup/);
  await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Refresh", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear search", exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "Search orders" })).toHaveValue("pickup");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("orders.png"), fullPage: true });
});

test("failed reads show retry rather than a false empty state", async ({ page }) => {
  let unavailable = true;
  await page.route("**/api/customer/bookings?*", (route) =>
    unavailable
      ? route.fulfill({ status: 503, json: { message: "Orders unavailable", code: "UPSTREAM" } })
      : route.fulfill({ json: { items: [], total: 0, limit: 20, offset: 0, hasMore: false } }),
  );
  await page.goto("/member/orders?view=active");
  await expect(page.locator('.notice[role="alert"]')).toContainText("Orders unavailable");
  await expect(page.getByRole("heading", { name: "No matching orders" })).toHaveCount(0);
  unavailable = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "No matching orders" })).toBeVisible();
});

test("a first-time member can start a booking from the empty Orders page", async ({ page }) => {
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, limit: 20, offset: 0, hasMore: false } }),
  );
  await page.goto("/member/orders");
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a delivery" })).toHaveAttribute(
    "href",
    "/member/bookings/new",
  );
});

test("inbox mutations refresh the global unread count", async ({ page }) => {
  let unreadCount = 225;
  await page.unroute("**/api/customer/notifications/unread-count");
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount } }),
  );
  await page.route("**/api/customer/notifications?*", (route) =>
    route.fulfill({
      json: [
        {
          id: "notice-1",
          title: "Test notification",
          body: "Test body",
          isRead: unreadCount === 0,
          createdAt: "2026-09-01T00:00:00Z",
        },
      ],
    }),
  );
  await page.route("**/api/customer/notifications/read/all", (route) => {
    unreadCount = 0;
    return route.fulfill({ json: 225 });
  });
  await page.goto("/member/notifications");
  await expect(page.getByRole("button", { name: "Notifications, 225 unread" })).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications, 0 unread" })).toBeVisible();
});
