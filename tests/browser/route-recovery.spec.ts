import { test, expect } from "@playwright/test";

test("missing page offers guarded orders and help without horizontal overflow", async ({
  page,
}) => {
  expect((await page.goto("/does-not-exist"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Help", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Go to orders" }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
});

test("session outage stays recoverable and retry rechecks the server session", async ({
  page,
  context,
}, info) => {
  const cookie = {
    name: "renier-session-dev",
    domain: "localhost",
    path: "/",
    httpOnly: true,
    sameSite: "Lax" as const,
  };
  await context.addCookies([{ ...cookie, value: "fixture-service-outage" }]);
  await page.goto("/member/orders");
  await expect(page.getByRole("heading", { name: "Unable to load this page" })).toBeVisible();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expect(page.getByText("Private fixture outage detail")).toHaveCount(0);
  await expect(page.getByRole("main")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("route-recovery.png"), fullPage: true });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Unable to load this page" })).toBeVisible();
  await context.addCookies([{ ...cookie, value: "fixture-recovered" }]);
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false } }),
  );
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("navigation", { name: "Customer navigation" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Unable to load this page" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/member\/orders$/);
});
