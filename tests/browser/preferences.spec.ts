import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
} from "./support";

const original = factories.preferences({ marketing: { inApp: true, push: false, email: false } });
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
  await expect(table.getByRole("switch")).toHaveCount(12);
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
  // One member action sends exactly one channel patch.
  expect(writes.count).toBe(1);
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
  await expect(table.getByRole("switch")).toHaveCount(12);
});

// The backend returns these four categories directly (inside its transport envelope).
// Without email the Email column is left out; with it, it shows.
const backendDefaults = {
  booking: { inApp: true, push: true },
  delivery: { inApp: true, push: true },
  account: { inApp: true, push: true },
  marketing: { inApp: true, push: false },
};

for (const email of [false, true]) {
  test(`backend preferences render four rows at 375px with future email fields: ${email}`, async ({
    page,
    api,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const response = Object.fromEntries(
      Object.entries(backendDefaults).map(([category, channels]) => [
        category,
        email ? { ...channels, email: false } : channels,
      ]),
    );
    api.set({ "GET /api/customer/me/notification-preferences": { json: response } });
    await page.goto("/member/profile#notifications");
    const section = page.getByRole("region", { name: "Notifications" });
    await expect(section.getByRole("row")).toHaveCount(5);
    for (const title of [
      "Booking updates",
      "Delivery updates",
      "Account and security",
      "Promotions",
    ]) {
      for (const channel of ["In-app", "Push"]) {
        const control = section.getByRole("switch", { name: `${title}: ${channel}`, exact: true });
        await control.scrollIntoViewIfNeeded();
        await expect(control).toBeVisible();
        await expect(control).toBeEnabled();
      }
    }
    await expectNoHorizontalScroll(page);
  });
}

test("empty load errors explain the failure and retry restores all settings", async ({
  page,
  api,
}) => {
  api.set({
    "GET /api/customer/me/notification-preferences": { status: 503, json: { message: "" } },
  });
  await page.goto("/member/profile#notifications");
  const section = page.getByRole("region", { name: "Notifications" });
  await expect(section.getByRole("alert")).toContainText("Couldn't load notification settings.");
  api.set({ "GET /api/customer/me/notification-preferences": { json: backendDefaults } });
  await section.getByRole("button", { name: "Try again" }).click();
  await expect(section.getByRole("switch")).toHaveCount(8);
  await expect(section.getByRole("alert")).toHaveCount(0);
});

test("loading notification settings has an accessible status", async ({ page, api }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  api.set({
    "GET /api/customer/me/notification-preferences": async () => {
      await held;
      return { json: backendDefaults };
    },
  });
  try {
    await page.goto("/member/profile#notifications");
    await expect(page.getByRole("status", { name: "Loading notification settings" })).toBeVisible();
    release();
    await expect(
      page.getByRole("region", { name: "Notifications" }).getByRole("switch"),
    ).toHaveCount(8);
  } finally {
    release();
  }
});

test("the Email switch saves only the email channel and says where emails go", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context, "unconfirmed");
  let state = factories.preferences();
  const writes = expectRequests(page, "PATCH", "/api/customer/me/notification-preferences");
  api.set({
    "GET /api/customer/me/notification-preferences": () => ({ json: state }),
    "PATCH /api/customer/me/notification-preferences": () => {
      state = { ...state, delivery: { ...state.delivery, email: true } };
      return { json: state };
    },
  });
  await page.goto("/member/profile#notifications");
  const section = page.getByRole("region", { name: "Notifications" });
  await expect(section.getByRole("columnheader", { name: "Email" })).toBeVisible();
  const email = section.getByRole("switch", { name: "Delivery updates: Email" });
  await expect(email).not.toBeChecked();
  await email.click();
  await expect(
    section.getByRole("row").filter({ hasText: "Delivery updates" }).getByRole("status"),
  ).toHaveText("Saved");
  await expect(email).toBeChecked();
  await writes.toHaveBodies([{ delivery: { email: true } }]);
  await expect(section).toContainText("Emails go only to a confirmed email address.");
  await expectNoHorizontalScroll(page);
});
