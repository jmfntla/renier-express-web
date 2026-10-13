import { test, expect } from "@playwright/test";

test("deleting one notification preserves the others and restores focus", async ({
  page,
  context,
}, info) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-notices",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  let items = ["first", "second"].map((id) => ({
    id,
    title: `${id} delivery update`,
    body: "Test notification",
    isRead: false,
    createdAt: "2026-09-01T00:00:00Z",
  }));
  await page.route("**/api/customer/notifications?*", (route) => route.fulfill({ json: items }));
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: items.length } }),
  );
  let writes = 0;
  await page.route("**/api/customer/notifications/first", (route) => {
    expect(route.request().method()).toBe("DELETE");
    writes++;
    items = items.filter((item) => item.id !== "first");
    return route.fulfill({ json: { message: "Deleted" } });
  });
  await page.goto("/member/notifications");
  await page
    .getByRole("article")
    .filter({ hasText: "first delivery update" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Delete notification?" });
  await expect(dialog).toContainText("first delivery update");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("notification-confirmation.png"), fullPage: true });
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Delete notification", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("second delivery update");
  await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeFocused();
  expect(writes).toBe(1);
});

test("notification deletion supports cancellation, failure recovery and clear-all scope", async ({
  page,
  context,
}) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-notices",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  let items = [
    {
      id: "notice-delete",
      title: "Delivery update",
      body: "Test notification",
      isRead: false,
      createdAt: "2026-09-01T00:00:00Z",
    },
  ];
  await page.route("**/api/customer/notifications?*", (route) => route.fulfill({ json: items }));
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: items.length } }),
  );
  let writes = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/customer/notifications/notice-delete", async (route) => {
    writes++;
    await held;
    await route.fulfill({ status: 503, json: { message: "Delete could not be completed." } });
  });
  await page.goto("/member/notifications");
  const trigger = page.getByRole("button", { name: "Delete", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delivery update");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(writes).toBe(0);
  await trigger.click();
  try {
    await dialog.getByRole("button", { name: "Delete notification", exact: true }).click();
    await expect.poll(() => writes).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Deleting..." })).toBeDisabled();
    release();
    await expect(dialog.getByRole("alert")).toContainText("Delete could not be completed");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(trigger).toBeFocused();
    await page.route("**/api/customer/notifications", (route) => {
      expect(route.request().method()).toBe("DELETE");
      writes++;
      items = [];
      return route.fulfill({ json: { message: "Deleted" } });
    });
    await page.getByRole("button", { name: "Clear all", exact: true }).click();
    await expect(dialog).toContainText("including ones not shown on this page");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Delete all notifications" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole("heading", { name: "No notifications" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeFocused();
    expect(writes).toBe(2);
  } finally {
    release();
  }
});
