import { test, expect, pressEnterOn } from "./support";
import { expectUnloadGuard } from "./support/unsaved-changes";

test("registration guards the logo with its title; Continue and Back stay in the flow", async ({
  page,
}) => {
  await page.goto("/register");
  await expectUnloadGuard(page, false);
  const firstName = page.getByLabel(/^First name/);
  await firstName.fill("Test");
  const logo = page.getByRole("link", { name: "Renier Express home" });
  await pressEnterOn(logo);
  const dialog = page.getByRole("alertdialog", { name: "Leave registration?" });
  await expect(dialog).toContainText("What you entered on this page will be lost.");
  await page.keyboard.press("Escape");
  await expect(logo).toBeFocused();
  await expect(firstName).toHaveValue("Test");
  await firstName.fill("");
  await expectUnloadGuard(page, false);
  await firstName.fill("Test");
  await page.getByLabel(/^Last name/).fill("Member");
  await page.getByLabel(/^Mobile number/).fill("09123456789");
  await page.getByLabel(/^Email/).fill("member@example.invalid");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Choose a password" })).toBeVisible();
  await expect(dialog).not.toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(firstName).toHaveValue("Test");
  await pressEnterOn(logo);
  await dialog.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("recovery guards each editable step and is clean after reset", async ({ page, api }) => {
  api.set({
    "POST /api/auth/forgot-password": { json: { message: "Code sent." } },
    "POST /api/auth/reset-password": { json: { message: "Password updated." } },
  });
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("link", { name: "Back to sign in" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Send code" }).click();
  await expectUnloadGuard(page, false);
  await page.getByLabel(/^6-digit code/).fill("123456");
  await expectUnloadGuard(page, true);
  await page.getByLabel(/^New password/).fill("Testing123!");
  await page.getByLabel(/^Confirm new password/).fill("Testing123!");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByRole("heading", { name: "Password updated" })).toBeVisible();
  await expectUnloadGuard(page, false);
});
