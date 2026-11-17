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

test("orders table shows status first-class, links whole rows, and phones get cards", async ({
  page,
  api,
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
  if (info.project.name === "desktop") {
    const table = page.getByRole("table", { name: "Orders", exact: true });
    await expect(table.getByRole("columnheader")).toHaveText([
      "Reference",
      "Recipient",
      "Status",
      "Delivery",
      "Address",
    ]);
    const link = table.getByRole("link", { name: "Maria Test Recipient with a long family name" });
    await expect(link).toHaveAttribute("href", "/member/bookings/order-1");
    await expect(table).toContainText("Failed attempt");
    await expect(table).toContainText("Choose a new delivery date");
    await expect(table).not.toContainText("2026-10-02");
    await page.screenshot({ path: info.outputPath("orders-table-desktop.png"), fullPage: true });
    await tab(page);
    await link.focus();
    await expect(link).toBeFocused();
  }
  // Phones: every card shows its status, with no horizontal scroll even at 320 px.
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.getByRole("table")).toBeHidden();
  const card = page.getByRole("article").filter({ hasText: "Maria Test Recipient" });
  const status = card.getByText("Failed attempt", { exact: true });
  await expect(status).toBeVisible();
  const [statusBox, cardBox] = [await status.boundingBox(), await card.boundingBox()];
  expect(statusBox!.x + statusBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
  await expect(
    card.getByRole("link", { name: "Maria Test Recipient with a long family name" }),
  ).toHaveAttribute("href", "/member/bookings/order-1");
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("orders-cards-narrow.png"), fullPage: true });
});

test("Home ranks what needs attention, then ongoing, then recent, from one read", async ({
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
        { ...order, recipientName: "Failed Person" },
        {
          ...order,
          id: "order-2",
          referenceCode: "REF-002",
          recipientName: "Moving Person",
          currentStatus: "out_for_delivery",
        },
        {
          ...order,
          id: "order-5",
          referenceCode: "REF-005",
          recipientName: "Waiting Person",
          currentStatus: "confirmed",
        },
        {
          ...order,
          id: "order-3",
          referenceCode: "REF-003",
          recipientName: "Done Person",
          currentStatus: "delivered",
        },
        {
          ...order,
          id: "order-4",
          referenceCode: "REF-004",
          recipientName: "Returned Person",
          currentStatus: "returned_to_sender",
        },
      ]),
    },
    "GET /api/customer/bookings/order-2/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
  await page.goto("/member");
  await expect(page.getByText("2 need your attention · 1 ongoing")).toBeVisible();
  // The order out for delivery leads, with Track.
  const live = page.getByRole("region", { name: "Out for delivery: Moving Person" });
  await expect(live).toContainText("Moving Person");
  await expect(
    live.getByRole("link", { name: "Track the delivery to Moving Person" }),
  ).toBeVisible();
  const attention = page.getByRole("region", { name: "Also needs your attention" });
  await expect(attention).toContainText("Failed Person");
  await expect(attention).toContainText("Delivery failed on Oct 2. Choose a new date.");
  await expect(
    attention.getByRole("link", { name: "Reschedule the delivery to Failed Person" }),
  ).toHaveAttribute("href", "/member/bookings/order-1?action=reschedule");
  const ongoing = page.getByRole("region", { name: "Ongoing" });
  await expect(ongoing).toContainText("Waiting Person");
  await expect(ongoing).not.toContainText("Failed Person");
  const recent = page.getByRole("region", { name: "Recent" });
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
  // A page past the end goes to the last page.
  await page.goto("/member/orders?view=active&search=pickup&page=9");
  await expect(page).toHaveURL(/page=2(?:&|$)/);
  await expect(page.getByRole("button", { name: "Ongoing", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("25 orders match “pickup”")).toBeVisible();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(
    page.getByText("This list covers your 200 most recent orders.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delivered", exact: true }).click();
  await expect(page).toHaveURL(/\?search=pickup&view=delivered$/);
  await expect(page.getByText("2 orders match “pickup”")).toBeVisible();
  // One page: no paging controls.
  await expect(page.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
  const results = page.getByRole("main");
  await expect(results).toContainText("REF-D-1");
  await expect(results).not.toContainText("REF-A-0");
  // The navbar search shows the current search and replaces it on Enter.
  const search = page.getByRole("searchbox", { name: "Search orders" });
  await expect(search).toHaveValue("pickup");
  await search.fill("Test pickup");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/member\/orders\?search=Test\+pickup$/);
  await expect(page.getByRole("button", { name: "Refresh", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear search", exact: true }).first().click();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expect(search).toHaveValue("");
  await page.goBack();
  await expect(search).toHaveValue("Test pickup");
  const queries = orderReads.requests.map((request) => new URL(request.url()).searchParams);
  expect(queries.some((query) => query.has("view"))).toBe(false);
  expect(queries.map((query) => query.get("search") ?? "")).toContain("Test pickup");
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("orders.png"), fullPage: true });
});

test("All pages through every order on the backend", async ({ page, api }) => {
  const reads = expectRequests(page, "GET", "/api/customer/bookings");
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
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await expect(page.getByRole("button", { name: "Previous", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(page.getByRole("main")).toContainText("REF-P20-0");
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  expect(reads.requests.map((request) => new URL(request.url()).search)).toContain(
    "?limit=20&offset=20",
  );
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
  await expect(
    page.getByRole("alert").filter({ hasText: "Your orders could not be loaded" }),
  ).toContainText("Orders unavailable");
  await expect(page.getByRole("heading", { name: "No ongoing orders" })).toHaveCount(0);
  // The filters stay usable while the list cannot load.
  await expect(page.getByRole("button", { name: "All", exact: true })).toBeVisible();
  unavailable = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "No ongoing orders" })).toBeVisible();
  await page.getByRole("button", { name: "Show all orders" }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
});

test("a first-time member sees one way to book on the empty Orders page", async ({ page }) => {
  await page.goto("/member/orders");
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Book a delivery" })).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Book a delivery" })).toHaveAttribute(
    "href",
    "/member/bookings/new",
  );
  // Nothing that needs orders: no filters and no paging.
  await expect(main.getByRole("group", { name: "Filter orders" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Next" })).toHaveCount(0);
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
