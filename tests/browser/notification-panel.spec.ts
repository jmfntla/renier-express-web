import { test, expect } from "@playwright/test";

test("inbox recovers from loading and errors, contains long titles, and pages within the dropdown", async ({
  page,
  context,
}, info) => {
  if (info.project.name === "mobile") await page.setViewportSize({ width: 320, height: 568 });
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-panel-states",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false } }),
  );
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 20 } }),
  );
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let state: "error" | "list" | "empty" = "error";
  const offsets: number[] = [];
  await page.route("**/api/customer/notifications?*", async (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get("offset"));
    offsets.push(offset);
    await held;
    if (state === "error")
      return route.fulfill({
        status: 503,
        json: { message: "Notifications unavailable. Try refreshing." },
      });
    return route.fulfill({
      json:
        state === "empty"
          ? []
          : Array.from({ length: offset === 0 ? 20 : 1 }, (_, i) => ({
              id: `notice-${offset + i}`,
              title:
                i === 0 && offset === 0
                  ? "DeliveryReference".repeat(20)
                  : `Delivery update ${offset + i}`,
              body: "Your delivery status has changed. ".repeat(5),
              isRead: false,
              createdAt: "2026-09-01T00:00:00Z",
            })),
    });
  });
  await page.goto("/member/orders");
  await page.getByRole("button", { name: /^Notifications/ }).click();
  const panel = page.getByRole("region", { name: "Notification inbox" });
  try {
    await expect(panel.getByText("Loading notifications...")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Refresh", exact: true })).toBeDisabled();
    release();
    await expect(panel.getByText("Notifications unavailable. Try refreshing.")).toBeVisible();
    await expect(panel.getByRole("heading", { name: "No notifications" })).toHaveCount(0);
    state = "list";
    await panel.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(panel.locator("article")).toHaveCount(20);
    const dimensions = await panel.evaluate((element) => ({
      width: element.clientWidth,
      scrollWidth: element.scrollWidth,
      height: element.clientHeight,
      scrollHeight: element.scrollHeight,
      bottom: element.getBoundingClientRect().bottom,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
    expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.height);
    expect(dimensions.bottom).toBeLessThanOrEqual(page.viewportSize()!.height);
    await page.screenshot({ path: info.outputPath("notification-long-list.png"), fullPage: true });
    const refresh = panel.getByRole("button", { name: "Refresh", exact: true });
    await refresh.scrollIntoViewIfNeeded();
    const refreshBox = await refresh.boundingBox();
    const loadBox = await panel
      .getByRole("button", { name: "Load more", exact: true })
      .boundingBox();
    expect(Math.abs(refreshBox!.x - loadBox!.x)).toBeLessThan(2);
    expect(loadBox!.y + loadBox!.height).toBeLessThanOrEqual(refreshBox!.y);
    await page.screenshot({ path: info.outputPath("notification-pagination.png"), fullPage: true });
    await panel.getByRole("button", { name: "Load more", exact: true }).click();
    await expect(panel.locator("article")).toHaveCount(21);
    await expect(panel.getByRole("button", { name: "Load more", exact: true })).toHaveCount(0);
    expect(offsets).toEqual([0, 0, 20]);
    await expect(page).toHaveURL(/\/member\/orders$/);
    state = "empty";
    await refresh.click();
    await expect(panel.getByRole("heading", { name: "No notifications" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Clear all", exact: true })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    release();
  }
});

test("bell opens an inbox without navigation; logo and Help preserve the session", async ({
  page,
  context,
}, info) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-panel",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false } }),
  );
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 1 } }),
  );
  await page.route("**/api/customer/notifications?*", (route) =>
    route.fulfill({
      json: [
        {
          id: "notice-panel",
          title: "Delivery update",
          body: "Your delivery status has changed.",
          isRead: false,
          createdAt: "2026-09-01T00:00:00Z",
        },
      ],
    }),
  );
  await page.goto("/member/orders");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await bell.click();
  const panel = page.getByRole("region", { name: "Notification inbox" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Delivery update", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/member\/orders$/);
  const closeBounds = await panel
    .getByRole("button", { name: "Close notifications" })
    .boundingBox();
  const readBounds = await panel.getByRole("button", { name: "Mark all as read" }).boundingBox();
  expect(
    Math.abs(closeBounds!.x + closeBounds!.width - readBounds!.x - readBounds!.width),
  ).toBeLessThan(2);
  const bounds = await panel.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: info.outputPath("notification-panel.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
  await page.keyboard.press("Enter");
  await panel.getByRole("button", { name: "Clear all", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Account", exact: true })).toBeFocused();
  await bell.click();
  await page.mouse.click(5, 5);
  await expect(panel).toHaveCount(0);
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/member$/);
  await page.goto("/help-faqs");
  await expect(page.getByRole("link", { name: "My account", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/member$/);
  expect(
    (await context.cookies()).find((cookie) => cookie.name === "renier-session-dev")?.value,
  ).toBe("fixture-panel");
  await page.goto("/member/notifications");
  await expect(page).toHaveURL(/\/member\?notifications=open$/);
  await expect(panel).toBeVisible();
});
