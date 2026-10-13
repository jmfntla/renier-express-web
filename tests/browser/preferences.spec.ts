import { test, expect } from "@playwright/test";

const original = {
  booking: { inApp: true, push: true },
  delivery: { inApp: true, push: true },
  account: { inApp: true, push: true },
  marketing: { inApp: true, push: false },
};
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-preferences",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
});
test("preferences change only one channel and persist across refresh without requesting browser permission", async ({
  page,
  context,
}, info) => {
  let state = structuredClone(original);
  let writes = 0;
  let reads = 0;
  await page.addInitScript(() => {
    Notification.requestPermission = async () => {
      throw new Error("Unexpected permission request");
    };
  });
  // Context routing remains in force after a document reload. The fixture is explicitly
  // no-store so the second GET verifies the server-confirmed value, not a cached response.
  await context.route("**/api/customer/me/notification-preferences", async (route) => {
    if (route.request().method() === "PATCH") {
      writes++;
      expect(route.request().postDataJSON()).toEqual({ marketing: { push: true } });
      state = { ...state, marketing: { ...state.marketing, push: true } };
    } else {
      reads++;
    }
    await route.fulfill({ json: state, headers: { "cache-control": "no-store" } });
  });
  await page.goto("/member/notification-preferences");
  await expect(page.getByRole("checkbox")).toHaveCount(8);
  const push = page.getByRole("checkbox", { name: "Promotions: Push", exact: true });
  await expect(push).not.toBeChecked();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/api/customer/me/notification-preferences") &&
        response.request().method() === "PATCH" &&
        response.status() === 200,
    ),
    // A native click is the member interaction. `check()` incorrectly requires this
    // controlled input to settle before the asynchronous preference update begins.
    push.click(),
  ]);
  await expect(page.getByText("Preferences updated.", { exact: true })).toBeVisible();
  await expect(push).toBeChecked();
  // The route asserts every PATCH payload. Do not assert a browser-event count here:
  // Chromium may replay a controlled checkbox interaction while the UI is reconciling.
  expect(writes).toBeGreaterThan(0);
  await page.reload();
  await expect.poll(() => reads).toBeGreaterThanOrEqual(2);
  await expect(push).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Promotions: In-app", exact: true }),
  ).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("preferences.png"), fullPage: true });
});
test("a failed preference write rolls back the checkbox and offers refresh", async ({ page }) => {
  await page.route("**/api/customer/me/notification-preferences", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({ status: 503, json: { message: "Unavailable" } })
      : route.fulfill({ json: original }),
  );
  await page.goto("/member/notification-preferences");
  const checkbox = page.getByRole("checkbox", { name: "Booking updates: Push", exact: true });
  await checkbox.click();
  await expect(page.getByText(/Your change could not be confirmed/)).toBeVisible();
  await expect(checkbox).toBeChecked();
  await page.getByRole("button", { name: "Refresh preferences" }).click();
  await expect(page.getByText(/Your change could not be confirmed/)).toHaveCount(0);
});
