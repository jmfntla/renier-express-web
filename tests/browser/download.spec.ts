import { test, expect, signInAs } from "./support";

test("the Android app page offers the file and keeps screenshots closed until asked", async ({
  page,
}) => {
  await page.goto("/download");
  await expect(page.getByRole("link", { name: "Download", exact: true })).toHaveAttribute(
    "href",
    "/download/android",
  );
  await expect(page.getByText("Version 1.0.16 · 62.6 MB")).toBeVisible();

  const playProtect = page.getByRole("img", { name: /More details circled/ });
  await expect(playProtect).toBeHidden();
  const step = page.getByRole("listitem").filter({ hasText: "If Play Protect blocks it" });
  await step.getByText("Screenshots").click();
  await expect(playProtect).toBeVisible();
  await expect
    .poll(() => playProtect.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole("listitem").filter({ hasText: "Open it" }).getByText("Screenshots").click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Tap Install" })
    .getByText("Screenshot")
    .click();
  await expect(page.getByRole("img", { name: /Install circled/ }).last()).toBeVisible();
});

test("every page links to the Android app from the footer", async ({ page }) => {
  await page.goto("/help-faqs");
  await page.getByRole("contentinfo").getByRole("link", { name: "Android app" }).click();
  await expect(page).toHaveURL(/\/download$/);
  await expect(
    page.getByRole("heading", { name: "Renier Express for Android", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("contentinfo").getByText("Android app")).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("a signed-in member reaches the Android app from the account menu and stays signed in", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto("/member/orders");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.locator("#account-menu").getByRole("link", { name: "Android app" }).click();
  await expect(page).toHaveURL(/\/download$/);
  await expect(page.getByRole("button", { name: "Account", exact: true })).toBeVisible();
});

test("a visitor reaches the Android app from the header on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/login");
  await page.getByRole("banner").getByRole("link", { name: "Android app" }).click();
  await expect(page).toHaveURL(/\/download$/);
  await expect(page.getByRole("banner").getByText("Android app")).toHaveAttribute(
    "aria-current",
    "page",
  );
});
