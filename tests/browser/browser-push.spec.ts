import { test, expect, factories, signInAs } from "./support";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({ "GET /api/customer/me/notification-preferences": { json: factories.preferences() } });
});
test("default-off browser push leaves the inbox and account channel settings usable", async ({
  page,
}, info) => {
  await page.goto("/member/notification-preferences");
  await expect(page.getByRole("heading", { name: "This browser" })).toBeVisible();
  await expect(
    page.getByText(
      "Push notifications in this browser are currently unavailable. You can still use your inbox.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enable notifications in this browser" }),
  ).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Booking updates: Push" })).toBeEnabled();
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
    )
    .toBe(0);
  await page.screenshot({ path: info.outputPath("browser-push-unavailable.png"), fullPage: true });
});
test("denied browser permission does not change global push preferences", async ({ page, api }) => {
  await page.goto("/login");
  test.skip(
    !(await page.evaluate(() => "Notification" in window)),
    "This browser has no Notification API (iPhone Safari offers it only to Home Screen web apps).",
  );
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "denied" });
  });
  api.set({ "GET /api/push": { json: { available: true, registered: false } } });
  await page.goto("/member/notification-preferences");
  await expect(page.getByText(/Notifications are blocked/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enable notifications in this browser" }),
  ).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "Booking updates: Push" })).toBeChecked();
});
test("bundled worker installs without controlling or caching member pages", async ({
  page,
  request,
}) => {
  const response = await request.get("/push/worker.js");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  await page.goto("/member/notification-preferences");
  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register("/push/worker.js", {
      scope: "/push/",
    });
    const current = registration.installing ?? registration.waiting ?? registration.active;
    if (current && current.state !== "activated")
      await new Promise<void>((resolve, reject) => {
        current.addEventListener("statechange", () => {
          if (current.state === "activated") resolve();
          if (current.state === "redundant") reject(new Error("Worker failed"));
        });
      });
    const result = registration.scope;
    await registration.unregister();
    return result;
  });
  expect(scope).toBe("http://localhost:3002/push/");
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  expect(await page.evaluate(async () => await caches.keys())).toEqual([]);
});
