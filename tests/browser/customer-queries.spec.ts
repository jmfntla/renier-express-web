import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
  tab,
} from "./support";

const order = factories.orderSummaryOf({
  id: "order-1",
  referenceCode: "REF-001",
  currentStatus: "failed_attempt",
  recipientName: "Test Recipient",
  pickupAddress: "Test pickup",
  dropoffAddress: "Test delivery address",
  preferredPickupDate: "2026-10-01",
  preferredDeliveryDate: "2026-10-02",
});

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/notifications": {
      json: [factories.notification({ title: "Test notification", body: "Test body" })],
    },
  });
});

const withStatus = (status: string, count: number, prefix: string) =>
  Array.from({ length: count }, (_, index) =>
    factories.orderSummaryOf({
      ...order,
      id: `${prefix}-${index}`,
      referenceCode: `REF-${prefix}-${index}`,
      currentStatus: status,
    }),
  );

test("orders table keeps dates and keyboard access at narrow widths with long content", async ({
  page,
  api,
  browserName,
}, info) => {
  api.set({
    "GET /api/customer/bookings": {
      json: factories.ordersPage(
        [
          {
            ...order,
            recipientName: "Maria Test Recipient with a long family name",
            dropoffAddress:
              "Building 24, Floor 15, Unit 1509, A very long delivery address with additional directions",
          },
        ],
        { limit: 20 },
      ),
    },
  });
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
  await expectNoHorizontalScroll(page);
  const scroll = page.getByRole("group", { name: "Orders: scrollable table" });
  await scroll.focus();
  await expect(scroll).toBeFocused();
  if (browserName === "webkit" && info.project.name === "mobile") {
    // iPhone WebKit has no hardware keyboard, so arrow keys never scroll there;
    // members swipe. Check that the focused area is the one that scrolls.
    expect(await scroll.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
      true,
    );
  } else {
    await expect
      .poll(async () => {
        await page.keyboard.press("ArrowRight");
        return scroll.evaluate((element) => element.scrollLeft);
      })
      .toBeGreaterThan(0);
  }
  await tab(page);
  await expect(table.getByRole("link", { name: "REF-001" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("orders-table-narrow.png"), fullPage: true });
});

test("home groups recent orders into ongoing and finished, as the mobile app does", async ({
  page,
  api,
}, info) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/customer/")) requests.push(request.url());
  });
  const orderReads = expectRequests(page, "GET", "/api/customer/bookings");
  api.set({
    "GET /api/customer/bookings": {
      json: factories.ordersPage([
        order,
        { ...order, id: "order-2", referenceCode: "REF-002", currentStatus: "out_for_delivery" },
        { ...order, id: "order-3", referenceCode: "REF-003", currentStatus: "delivered" },
        {
          ...order,
          id: "order-4",
          referenceCode: "REF-004",
          currentStatus: "returned_to_sender",
        },
      ]),
    },
  });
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
  const searches = orderReads.requests.map((request) => new URL(request.url()).search);
  expect(new Set(searches)).toEqual(new Set(["?limit=200&offset=0"]));
  expect(requests.some((url) => /summary|unread-count|view=/.test(url))).toBe(false);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("dashboard.png"), fullPage: true });
});

test("filters group the recent orders on the page and page through them", async ({
  page,
  api,
}, info) => {
  const orderReads = expectRequests(page, "GET", "/api/customer/bookings");
  api.set({
    "GET /api/customer/bookings": {
      json: factories.ordersPage(
        [...withStatus("failed_attempt", 25, "A"), ...withStatus("delivered", 2, "D")],
        { total: 260, hasMore: true },
      ),
    },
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
  const queries = orderReads.requests.map((request) => new URL(request.url()).searchParams);
  expect(queries.some((query) => query.has("view"))).toBe(false);
  expect(queries.every((query) => query.get("limit") === "200")).toBe(true);
  expect(queries.map((query) => query.get("search") ?? "")).toContain("Test pickup");
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("orders.png"), fullPage: true });
});

test("All pages through every order on the backend", async ({ page, api }) => {
  api.set({
    "GET /api/customer/bookings": ({ query }) => {
      const offset = Number(query.get("offset"));
      return {
        json: factories.ordersPage(withStatus("delivered", 20, `P${offset}`), {
          total: 45,
          limit: 20,
          offset,
          hasMore: offset < 40,
        }),
      };
    },
  });
  await page.goto("/member/orders");
  await expect(page.getByText("45 orders", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/offset=20/);
  await expect(page.getByRole("table", { name: "Orders" })).toContainText("REF-P20-0");
});

test("failed reads show retry rather than a false empty state", async ({ page, api }) => {
  let unavailable = true;
  api.set({
    "GET /api/customer/bookings": () =>
      unavailable
        ? { status: 503, json: { message: "Orders unavailable", code: "UPSTREAM" } }
        : { json: factories.ordersPage([], { limit: 20 }) },
  });
  await page.goto("/member/orders?view=active");
  await expect(page.locator('.notice[role="alert"]')).toContainText("Orders unavailable");
  await expect(page.getByRole("heading", { name: "No matching orders" })).toHaveCount(0);
  unavailable = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "No matching orders" })).toBeVisible();
});

test("a first-time member can start a booking from the empty Orders page", async ({ page }) => {
  await page.goto("/member/orders");
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a delivery" })).toHaveAttribute(
    "href",
    "/member/bookings/new",
  );
});

test("inbox mutations refresh the unread dot", async ({ page, api }) => {
  let read = false;
  api.set({
    "GET /api/customer/notifications": () => ({
      json: [
        factories.notification({ title: "Test notification", body: "Test body", isRead: read }),
      ],
    }),
    "PATCH /api/customer/notifications/read/all": () => {
      read = true;
      return { json: 1 };
    },
  });
  await page.goto("/member/notifications");
  await expect(page.getByRole("button", { name: "Notifications, unread" })).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
});
