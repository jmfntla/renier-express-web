import {
  test,
  expect,
  expectNoHorizontalScroll,
  factories,
  pressEnterOn,
  sessionCookie,
  signInAs,
  tab,
} from "./support";

test("inbox recovers from loading and errors, contains long titles, and pages within the dropdown", async ({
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
        return { status: 503, json: { message: "Notifications unavailable. Try refreshing." } };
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
    // The unread dot also reads the first page, so only "Load more" requests offset 20.
    expect(offsets.filter((offset) => offset === 20)).toEqual([20]);
    expect(offsets.every((offset) => offset === 0 || offset === 20)).toBe(true);
    await expect(page).toHaveURL(/\/member\/orders$/);
    state = "empty";
    await refresh.click();
    await expect(panel.getByRole("heading", { name: "No notifications" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Clear all", exact: true })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
    await expectNoHorizontalScroll(page);
  } finally {
    release();
  }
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
  await page.mouse.click(5, 5);
  await expect(panel).toHaveCount(0);
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/member$/);
  await page.goto("/help-faqs");
  await expect(page.getByRole("link", { name: "My account", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/member$/);
  expect((await sessionCookie(context))?.value).toBe(member.id);
  await page.goto("/member/notifications");
  await expect(page).toHaveURL(/\/member\?notifications=open$/);
  await expect(panel).toBeVisible();
});
