import { test, expect, expectNoHorizontalScroll, signInAs } from "./support";

test("missing page offers Sign in and Help to a visitor without horizontal overflow", async ({
  page,
}) => {
  expect((await page.goto("/does-not-exist"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Help", exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("session outage stays recoverable and retry rechecks the server session", async ({
  page,
  context,
  guards,
}, info) => {
  // React logs error #441 ("An error occurred in the Server Components render",
  // details omitted in production) before the route's error page takes over.
  guards.allowConsoleError(/Minified React error #441;/);
  // The fixture backend answers /me with a 503 for this account.
  await signInAs(context, "approved", { id: "fixture-service-outage" });
  await page.goto("/member/orders");
  await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toBeVisible();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expect(page.getByText("Private fixture outage detail")).toHaveCount(0);
  await expect(page.getByRole("main")).toHaveCount(1);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("route-recovery.png"), fullPage: true });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toBeVisible();
  await signInAs(context);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/member\/orders$/);
});
