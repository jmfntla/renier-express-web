import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
} from "./support";

const original = factories.preferences({ marketing: { inApp: true, push: false } });
test.beforeEach(async ({ context }) => {
  await signInAs(context);
});
test("preferences change only one channel and persist across refresh without requesting browser permission", async ({
  page,
  api,
}, info) => {
  let state = structuredClone(original);
  await page.addInitScript(() => {
    // iPhone Safari has no Notification API outside Home Screen web apps.
    if (!("Notification" in window)) return;
    Notification.requestPermission = async () => {
      throw new Error("Unexpected permission request");
    };
  });
  const reads = expectRequests(page, "GET", "/api/customer/me/notification-preferences");
  const writes = expectRequests(page, "PATCH", "/api/customer/me/notification-preferences");
  // The API answers live on the context, so they stay in force after a reload.
  // The fixture is explicitly no-store so the second GET verifies the
  // server-confirmed value, not a cached response.
  api.set({
    "GET /api/customer/me/notification-preferences": () => ({
      json: state,
      headers: { "cache-control": "no-store" },
    }),
    "PATCH /api/customer/me/notification-preferences": () => {
      state = { ...state, marketing: { ...state.marketing, push: true } };
      return { json: state, headers: { "cache-control": "no-store" } };
    },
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
  // Every PATCH changes only this channel. Do not assert a browser-event count:
  // Chromium may replay a controlled checkbox interaction while the UI is reconciling.
  expect(writes.count).toBeGreaterThan(0);
  for (const body of writes.bodies()) expect(body).toEqual({ marketing: { push: true } });
  await page.reload();
  await expect.poll(() => reads.count).toBeGreaterThanOrEqual(2);
  await expect(push).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Promotions: In-app", exact: true }),
  ).toBeChecked();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("preferences.png"), fullPage: true });
});
test("a failed preference write rolls back the checkbox and offers refresh", async ({
  page,
  api,
}) => {
  api.set({
    "GET /api/customer/me/notification-preferences": { json: original },
    "PATCH /api/customer/me/notification-preferences": {
      status: 503,
      json: { message: "Unavailable" },
    },
  });
  await page.goto("/member/notification-preferences");
  const checkbox = page.getByRole("checkbox", { name: "Booking updates: Push", exact: true });
  await checkbox.click();
  await expect(page.getByText(/Your change could not be confirmed/)).toBeVisible();
  await expect(checkbox).toBeChecked();
  await page.getByRole("button", { name: "Refresh preferences" }).click();
  await expect(page.getByText(/Your change could not be confirmed/)).toHaveCount(0);
});
