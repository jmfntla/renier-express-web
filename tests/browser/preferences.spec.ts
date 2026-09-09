import { test, expect } from "@playwright/test";

const original = { booking: { inApp: true, push: true }, delivery: { inApp: true, push: true }, account: { inApp: true, push: true }, marketing: { inApp: true, push: false } };
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([{ name: "renier-session-dev", value: "fixture-preferences", domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);
  await page.route("**/api/customer/notifications/unread-count", route => route.fulfill({ json: { unreadCount: 0 } }));
});
test("preferences change only one channel and persist across refresh without requesting browser permission", async ({ page }, info) => {
  let state = structuredClone(original); let writes = 0;
  await page.addInitScript(() => { Notification.requestPermission = async () => { throw new Error("Unexpected permission request"); }; });
  await page.route("**/api/customer/me/notification-preferences", route => {
    if (route.request().method() === "PATCH") {
      writes++; expect(route.request().postDataJSON()).toEqual({ marketing: { push: true } }); state = { ...state, marketing: { ...state.marketing, push: true } };
    }
    return route.fulfill({ json: state });
  });
  await page.goto("/member/notification-preferences");
  await expect(page.getByRole("checkbox")).toHaveCount(8);
  await page.getByRole("checkbox", { name: "Promotions: Push", exact: true }).check();
  await expect(page.getByText("Preferences updated.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Promotions: Push", exact: true })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Promotions: In-app", exact: true })).toBeChecked(); expect(writes).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("preferences.png"), fullPage: true });
});
test("a failed preference write rolls back the checkbox and offers refresh", async ({ page }) => {
  await page.route("**/api/customer/me/notification-preferences", route => route.request().method() === "PATCH" ? route.fulfill({ status: 503, json: { message: "Unavailable" } }) : route.fulfill({ json: original }));
  await page.goto("/member/notification-preferences");
  const checkbox = page.getByRole("checkbox", { name: "Booking updates: Push", exact: true });
  await checkbox.click();
  await expect(page.getByText(/Your change could not be confirmed/)).toBeVisible();
  await expect(checkbox).toBeChecked();
  await page.getByRole("button", { name: "Refresh preferences" }).click();
  await expect(page.getByText(/Your change could not be confirmed/)).toHaveCount(0);
});
