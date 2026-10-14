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
  await page.route("**/api/customer/notifications?*", (route) =>
    route.fulfill({
      json: [
        {
          id: "notice-1",
          title: "Test notification",
          body: "Test body",
          isRead: false,
          createdAt: "2026-09-01T00:00:00Z",
        },
      ],
    }),
  );
});

const withStatus = (status: string, count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) => ({
    ...order,
    id: `${prefix}-${index}`,
    referenceCode: `REF-${prefix}-${index}`,
    currentStatus: status,
  }));

test("home groups recent orders into ongoing and finished, as the mobile app does", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/customer/")) requests.push(request.url());
  });
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({
      json: {
        items: [
          order,
          { ...order, id: "order-2", referenceCode: "REF-002", currentStatus: "out_for_delivery" },
          { ...order, id: "order-3", referenceCode: "REF-003", currentStatus: "delivered" },
          {
            ...order,
            id: "order-4",
            referenceCode: "REF-004",
            currentStatus: "returned_to_sender",
          },
        ],
        total: 4,
        limit: 200,
        offset: 0,
        hasMore: false,
      },
    }),
  );
  await page.goto("/member");
  const ongoing = page.getByRole("region", { name: "Ongoing orders" });
  await expect(ongoing.getByRole("heading", { name: "Ongoing orders (2)" })).toBeVisible();
  await expect(ongoing).toContainText("REF-001");
  await expect(ongoing).toContainText("REF-002");
  await expect(ongoing).not.toContainText("REF-003");
  const recent = page.getByRole("region", { name: "Recent orders" });
  await expect(recent).toContainText("REF-003");
  await expect(recent).toContainText("REF-004");
  await expect(recent).not.toContainText("REF-001");
  await expect(page.getByRole("button", { name: "Notifications, unread" })).toBeVisible();
  const bookingRequests = requests.filter((url) => url.includes("/api/customer/bookings"));
  expect(new Set(bookingRequests.map((url) => new URL(url).search))).toEqual(
    new Set(["?limit=200&offset=0"]),
  );
  expect(requests.some((url) => /summary|unread-count|view=/.test(url))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("dashboard.png"), fullPage: true });
});

test("filters group the recent orders on the page and page through them", async ({
  page,
}, info) => {
  const searches: string[] = [];
  await page.route("**/api/customer/bookings?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.has("view")).toBe(false);
    expect(query.get("limit")).toBe("200");
    searches.push(query.get("search") ?? "");
    return route.fulfill({
      json: {
        items: [...withStatus("failed_attempt", 25, "A"), ...withStatus("delivered", 2, "D")],
        total: 260,
        limit: 200,
        offset: 0,
        hasMore: true,
      },
    });
  });
  await page.goto("/member/orders?view=active&search=pickup&offset=200");
  await expect(page).toHaveURL(/offset=20(?:&|$)/);
  await expect(page.getByRole("button", { name: "Ongoing", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("25 orders", { exact: true })).toBeVisible();
  await expect(
    page.getByText("This filter covers your 200 most recent orders.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delivered", exact: true }).click();
  await expect(page).toHaveURL(/offset=0&view=delivered/);
  await expect(page.getByText("2 orders", { exact: true })).toBeVisible();
  await expect(page.getByRole("table", { name: "Orders" })).toContainText("REF-D-1");
  await expect(page.getByRole("table", { name: "Orders" })).not.toContainText("REF-A-0");
  await page.getByRole("searchbox", { name: "Search orders" }).fill("Test pickup");
  await expect(page).toHaveURL(/search=Test\+pickup/);
  await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Refresh", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear search", exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: "Search orders" })).toHaveValue("pickup");
  expect(searches).toContain("Test pickup");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("orders.png"), fullPage: true });
});

test("All pages through every order on the backend", async ({ page }) => {
  await page.route("**/api/customer/bookings?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    const offset = Number(query.get("offset"));
    return route.fulfill({
      json: {
        items: withStatus("delivered", 20, `P${offset}`),
        total: 45,
        limit: 20,
        offset,
        hasMore: offset < 40,
      },
    });
  });
  await page.goto("/member/orders");
  await expect(page.getByText("45 orders", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/offset=20/);
  await expect(page.getByRole("table", { name: "Orders" })).toContainText("REF-P20-0");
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

test("inbox mutations refresh the unread dot", async ({ page }) => {
  let read = false;
  await page.unroute("**/api/customer/notifications?*");
  await page.route("**/api/customer/notifications?*", (route) =>
    route.fulfill({
      json: [
        {
          id: "notice-1",
          title: "Test notification",
          body: "Test body",
          isRead: read,
          createdAt: "2026-09-01T00:00:00Z",
        },
      ],
    }),
  );
  await page.route("**/api/customer/notifications/read/all", (route) => {
    read = true;
    return route.fulfill({ json: 1 });
  });
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, limit: 200, offset: 0, hasMore: false } }),
  );
  await page.goto("/member/notifications");
  await expect(page.getByRole("button", { name: "Notifications, unread" })).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
});
