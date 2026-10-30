import { test, expect, factories, signInAs } from "./support";
import { expectUnloadGuard } from "./support/unsaved-changes";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({ "GET /api/customer/addresses": { json: [factories.address()] } });
});

test("Back from an edited address can be kept, then discarded to the real previous page", async ({
  page,
}) => {
  await page.goto("/member/saved-addresses");
  await page.getByRole("link", { name: /Edit Home/ }).click();
  const label = page.getByLabel(/^Label/);
  await expect(label).toHaveValue("Home");
  await expectUnloadGuard(page, false);
  await label.fill("Changed");
  await expectUnloadGuard(page, true);
  // Back first consumes the guard entry; the original edit page stays rendered.
  await page.evaluate(() => history.back());
  const dialog = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(label).toHaveValue("Changed");
  await page.evaluate(() => history.back());
  await dialog.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL(/\/member\/saved-addresses$/);
  await expectUnloadGuard(page, false);
});

test("restoring an address label consumes the guard so Back needs only one step", async ({
  page,
}) => {
  await page.goto("/member/saved-addresses");
  await page.getByRole("link", { name: /Edit Home/ }).click();
  const label = page.getByLabel(/^Label/);
  await label.fill("Changed");
  await label.fill("Home");
  await expectUnloadGuard(page, false);
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\/member\/saved-addresses$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
