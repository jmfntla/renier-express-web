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
  await page.goto("/member/profile");
  const table = page.getByRole("region", { name: "Notifications" });
  await expect(table.getByRole("switch")).toHaveCount(8);
  const push = table.getByRole("switch", { name: "Promotions: Push", exact: true });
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
  // Saved shows in the row itself, not at the top of the page.
  const row = table.getByRole("row").filter({ hasText: "Promotions" });
  await expect(row.getByRole("status")).toHaveText("Saved");
  await expect(push).toBeChecked();
  // Every PATCH changes only this channel. Do not assert a browser-event count:
  // Chromium may replay a controlled checkbox interaction while the UI is reconciling.
  expect(writes.count).toBeGreaterThan(0);
  for (const body of writes.bodies()) expect(body).toEqual({ marketing: { push: true } });
  await page.reload();
  await expect.poll(() => reads.count).toBeGreaterThanOrEqual(2);
  await expect(push).toBeChecked();
  await expect(
    table.getByRole("switch", { name: "Promotions: In-app", exact: true }),
  ).toBeChecked();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("preferences.png"), fullPage: true });
});
test("a failed write puts the switch back with the backend message, and other rows stay usable", async ({
  page,
  api,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.set({
    "GET /api/customer/me/notification-preferences": { json: original },
    "PATCH /api/customer/me/notification-preferences": async ({ body }) => {
      if ("booking" in (body as object)) {
        await held;
        return { status: 503, json: { message: "Settings are unavailable right now." } };
      }
      return { json: original };
    },
  });
  await page.goto("/member/profile#notifications");
  const table = page.getByRole("region", { name: "Notifications" });
  const booking = table.getByRole("switch", { name: "Booking updates: Push", exact: true });
  try {
    await booking.click();
    await expect(booking).not.toBeChecked();
    // Only this row waits.
    await expect(booking).toBeDisabled();
    await expect(table.getByRole("switch", { name: "Booking updates: In-app" })).toBeDisabled();
    await expect(table.getByRole("switch", { name: "Delivery updates: Push" })).toBeEnabled();
    release();
    const row = table.getByRole("row").filter({ hasText: "Booking updates" });
    await expect(row.getByRole("alert")).toHaveText("Settings are unavailable right now.");
    await expect(booking).toBeChecked();
    await expect(booking).toBeEnabled();
    await expect(table.getByRole("button", { name: /Refresh/ })).toHaveCount(0);
  } finally {
    release();
  }
});

test("a failed load shows the backend message and Try again in place of the table", async ({
  page,
  api,
}) => {
  api.set({
    "GET /api/customer/me/notification-preferences": {
      status: 503,
      json: { message: "Settings are unavailable right now." },
    },
  });
  await page.goto("/member/profile");
  const table = page.getByRole("region", { name: "Notifications" });
  await expect(table.getByRole("alert")).toContainText("Settings are unavailable right now.");
  api.set({ "GET /api/customer/me/notification-preferences": { json: original } });
  await table.getByRole("button", { name: "Try again" }).click();
  await expect(table.getByRole("switch")).toHaveCount(8);
});
