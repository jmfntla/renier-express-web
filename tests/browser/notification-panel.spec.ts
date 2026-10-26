import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  pressEnterOn,
  sessionCookie,
  signInAs,
  tab,
} from "./support";

test("inbox recovers from loading and errors, contains long titles, and pages within the panel", async ({
  page,
  context,
  api,
}, info) => {
  if (info.project.name === "mobile") await page.setViewportSize({ width: 320, height: 568 });
  await signInAs(context);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let state: "error" | "list" | "empty" = "error";
  const offsets: number[] = [];
  api.set({
    "GET /api/customer/notifications": async ({ query }) => {
      const offset = Number(query.get("offset"));
      offsets.push(offset);
      await held;
      if (state === "error")
        return { status: 503, json: { message: "Notifications unavailable. Try again later." } };
      if (state === "empty") return { json: [] };
      return {
        json: Array.from({ length: offset === 0 ? 20 : 1 }, (_, i) =>
          factories.notification({
            id: `notice-${offset + i}`,
            title:
              i === 0 && offset === 0
                ? "DeliveryReference".repeat(20)
                : `Delivery update ${offset + i}`,
            body: "Your delivery status has changed. ".repeat(5),
          }),
        ),
      };
    },
  });
  await page.goto("/member/orders");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const panel = page.getByRole("region", { name: "Notification inbox" });
  try {
    // Loading: no controls that need data (P7).
    await expect(panel.getByRole("list", { name: "Loading notifications" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Clear all" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Refresh" })).toHaveCount(0);
    release();
    await expect(panel.getByText("Notifications unavailable. Try again later.")).toBeVisible();
    await expect(panel.getByText("No notifications yet")).toHaveCount(0);
    state = "list";
    await panel.getByRole("button", { name: "Try again" }).click();
    // Notifications without an order are buttons that mark them read.
    const rows = panel
      .getByRole("list", { name: "Notifications" })
      .getByRole("button", { name: /^Delivery/ });
    await expect(rows).toHaveCount(20);
    const dimensions = await panel.evaluate((element) => {
      const body = element.querySelector(".inbox-body")!;
      return {
        width: element.clientWidth,
        scrollWidth: element.scrollWidth,
        bodyHeight: body.clientHeight,
        bodyScroll: body.scrollHeight,
        bottom: element.getBoundingClientRect().bottom,
      };
    });
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
    expect(dimensions.bodyScroll).toBeGreaterThan(dimensions.bodyHeight);
    expect(dimensions.bottom).toBeLessThanOrEqual(page.viewportSize()!.height);
    // The header, toolbar and footer stay visible while the list scrolls.
    await expect(panel.getByRole("heading", { name: "Notifications" })).toBeInViewport();
    await expect(panel.getByRole("button", { name: "Clear all" })).toBeInViewport();
    await page.screenshot({ path: info.outputPath("notification-long-list.png") });
    const loadMore = panel.getByRole("button", { name: "Load more", exact: true });
    await loadMore.scrollIntoViewIfNeeded();
    await loadMore.click();
    await expect(rows).toHaveCount(21);
    await expect(rows.nth(20)).toBeFocused();
    await expect(loadMore).toHaveCount(0);
    // The bell and the inbox share one query, so only "Load more" asks for offset 20.
    expect(offsets.filter((offset) => offset === 20)).toEqual([20]);
    expect(offsets.every((offset) => offset === 0 || offset === 20)).toBe(true);
    await expect(page).toHaveURL(/\/member\/orders$/);
    state = "empty";
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Notifications/ }).click();
    await expect(panel.getByText("No notifications yet")).toBeVisible();
    await expect(panel.getByText("Booking and delivery updates will appear here.")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Clear all" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: "Notification settings" })).toBeVisible();
    await expectNoHorizontalScroll(page);
  } finally {
    release();
  }
});

test("a row names the recipient, uses one date pattern, marks read and opens its order", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  const now = Date.now();
  let notices = [
    factories.notification({
      id: "notice-order",
      title: "Out for delivery",
      body: "Arriving around 10:25 AM.",
      createdAt: new Date(now - 60_000).toISOString(),
      data: { orderId: "order-7" },
    }),
    factories.notification({
      id: "notice-read",
      title: "Booking confirmed",
      body: "Pickup tomorrow.",
      isRead: true,
      createdAt: "2026-09-01T08:10:00Z",
      data: { orderId: "order-8" },
    }),
  ];
  const marks = expectRequests(page, "PATCH", "/api/customer/notifications/:id/read");
  api.set({
    "GET /api/customer/notifications": () => ({ json: notices }),
    "PATCH /api/customer/notifications/:id/read": ({ params }) => {
      notices = notices.map((n) => (n.id === params.id ? { ...n, isRead: true } : n));
      return { json: notices.find((n) => n.id === params.id) };
    },
    "GET /api/customer/bookings": {
      json: factories.ordersPage([
        factories.orderSummaryOf({
          id: "order-7",
          referenceCode: "REF-1042",
          recipientName: "Maria Santos",
        }),
      ]),
    },
    "GET /api/customer/bookings/order-7": {
      json: factories.orderDetailOf({ id: "order-7", referenceCode: "REF-1042" }),
    },
  });
  await page.goto("/member/orders");
  const bell = page.getByRole("button", { name: "Notifications, unread" });
  await bell.click();
  const panel = page.getByRole("region", { name: "Notification inbox" });
  const row = panel.getByRole("link", { name: /^Out for delivery \(unread\)/ });
  await expect(row).toContainText("Maria Santos · Arriving around 10:25 AM.");
  await expect(row).toContainText(/Today, \d{1,2}:\d{2} (AM|PM) · REF-1042/);
  await expect(panel.getByRole("link", { name: /^Booking confirmed/ })).toContainText(
    "Sep 1, 4:10 PM",
  );
  await expect(panel.getByRole("button", { name: "Mark all as read" })).toBeVisible();
  await row.click();
  await marks.toHaveCount(1);
  expect(new URL(marks.requests[0].url()).pathname).toBe(
    "/api/customer/notifications/notice-order/read",
  );
  await expect(page).toHaveURL(/\/member\/bookings\/order-7$/);
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
});

test("bell opens an inbox without navigation; logo and Help preserve the session", async ({
  page,
  context,
  api,
}, info) => {
  const member = await signInAs(context);
  api.set({
    "GET /api/customer/notifications": {
      json: [factories.notification({ id: "notice-panel", title: "Delivery update" })],
    },
  });
  await page.goto("/member/orders");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await bell.click();
  const panel = page.getByRole("region", { name: "Notification inbox" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Notifications" })).toBeFocused();
  await expect(panel.getByText("Delivery update", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/member\/orders$/);
  // Close at the right of the header; Mark all as read at the right of the toolbar.
  const closeBounds = await panel
    .getByRole("button", { name: "Close notifications" })
    .boundingBox();
  const readBounds = await panel.getByRole("button", { name: "Mark all as read" }).boundingBox();
  expect(
    Math.abs(closeBounds!.x + closeBounds!.width - readBounds!.x - readBounds!.width),
  ).toBeLessThan(16);
  const bounds = await panel.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: info.outputPath("notification-panel.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  // The bell keeps focus after Escape when it was opened from the keyboard.
  await pressEnterOn(bell);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
  await page.keyboard.press("Enter");
  await panel.getByRole("button", { name: "Clear all", exact: true }).focus();
  await tab(page);
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Account", exact: true })).toBeFocused();
  await bell.click();
  await page.mouse.click(5, 300);
  await expect(panel).toHaveCount(0);
  await bell.click();
  await panel.getByRole("button", { name: "Close notifications" }).click();
  await expect(panel).toHaveCount(0);
  await bell.click();
  await panel.getByRole("link", { name: "Notification settings" }).click();
  await expect(page).toHaveURL(/\/member\/profile#notifications$/);
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/member$/);
  await page.goto("/help-faqs");
  // Signed in, Help keeps the member navbar and has no account or sign-in shortcuts.
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByRole("link", { name: "My account", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/member$/);
  expect((await sessionCookie(context))?.value).toBe(member.id);
  await page.goto("/member/notifications");
  await expect(page).toHaveURL(/\/member\?notifications=open$/);
  await expect(panel).toBeVisible();
});
