import { test, expect, signInAs } from "./support";
import { expectUnloadGuard } from "./support/unsaved-changes";

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("profile compares details with loaded values before leaving for Home", async ({ page }) => {
  await page.goto("/member/profile");
  const name = page.getByLabel("Full name", { exact: true });
  const original = await name.inputValue();
  await name.fill("Changed Member");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(name).toHaveValue("Changed Member");
  await name.fill(original);
  await expectUnloadGuard(page, false);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/member$/);
});

test("the password card Cancel discards its own edits without a prompt", async ({ page }) => {
  await page.goto("/member/profile");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await page.getByLabel("Current password", { exact: true }).fill("Old-password1");
  await expectUnloadGuard(page, true);
  await page.locator("#password").getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expectUnloadGuard(page, false);
});

test("change email code input also guards navigation", async ({ context, page }) => {
  await context.clearCookies();
  await signInAs(context, "pendingEmail");
  await page.goto("/member/profile");
  await expectUnloadGuard(page, false);
  await page.locator("#email-code").fill("123");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole("alertdialog", { name: "Discard your changes?" })).toBeVisible();
});
