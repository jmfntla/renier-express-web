import { expectUnloadGuard } from "./support/unsaved-changes";
import { test, expect, expectRequests, sessionCookie, signInAs, tokensSeen } from "./support";

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("sign-out dialog restores keyboard focus and stays open during a pending request", async ({
  page,
  api,
}) => {
  await page.goto("/member/orders");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  const trigger = page.getByRole("button", { name: "Sign out", exact: true }).first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Sign out?" });
  await expect(dialog.getByRole("button", { name: "Stay signed in" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const logouts = expectRequests(page, "POST", "/api/auth/logout");
  api.set({
    "POST /api/auth/logout": async () => {
      await held;
      return { status: 503, json: { message: "Sign out could not be completed. Try again." } };
    },
  });
  try {
    await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
    await logouts.toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Stay signed in" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Signing out…" })).toBeDisabled();
    release();
    await expect(dialog.getByRole("alert")).toContainText("Sign out could not be completed");
    await expect(dialog.getByRole("button", { name: "Stay signed in" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    expect(logouts.count).toBe(1);
  } finally {
    release();
  }
});

test("signing out clears the other tab and back navigation cannot restore member data", async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  await page.goto("/member/orders");
  await other.goto("/member/profile");
  await other
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Orders", exact: true })
    .click();
  await expect(other.getByRole("heading", { name: "Orders", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(other).toHaveURL(/\/login/);
  expect(await sessionCookie(context)).toBeUndefined();
  await other.goBack();
  await expect(other.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await expect(other.getByRole("link", { name: "Orders", exact: true })).toHaveCount(0);
  await other.close();
});

// The password change goes through the website server to the fixture backend,
// which returns a replacement token, so the browser stores a real Set-Cookie.
test("password replacement refreshes the second tab with the new HttpOnly cookie", async ({
  context,
  page,
  api,
}) => {
  const id = (await sessionCookie(context))!.value;
  const replaced = `${id}-rotated`;
  const other = await context.newPage();
  api.set({ "POST /api/customer/me/change-password": "passthrough" });
  const changes = expectRequests(page, "POST", "/api/customer/me/change-password");
  await page.goto("/member/profile");
  await other.goto("/member/profile");
  await other.getByLabel("Full name", { exact: true }).fill("Unsaved member");
  await expectUnloadGuard(other, true);
  const profileReads = expectRequests(page, "GET", "/member/profile");
  const pageReloaded = page.waitForRequest((request) => request.isNavigationRequest());
  const otherReloaded = other.waitForRequest((request) => request.isNavigationRequest());
  await page.getByRole("button", { name: "Change password" }).click();
  await page.locator("#current-password").fill("current-pass");
  await page.locator("#new-password").fill("Replacement-pass1");
  await page.locator("#confirm-password").fill("Replacement-pass1");
  await page.getByRole("button", { name: "Update password" }).click();
  await changes.toHaveBodies([
    { currentPassword: "current-pass", newPassword: "Replacement-pass1" },
  ]);
  await otherReloaded;
  await expect(other.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(other.getByLabel("Full name", { exact: true })).toHaveValue("Test Member");
  await expectUnloadGuard(other, false);
  await expect(other.getByRole("alertdialog")).toHaveCount(0);
  // The reloaded tab's session check reached the backend with the new token.
  await expect.poll(() => tokensSeen(id)).toContain(replaced);
  expect(await sessionCookie(context)).toMatchObject({ value: replaced, httpOnly: true });
  expect(await other.evaluate(() => document.cookie)).not.toContain(replaced);
  await pageReloaded;
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(page.locator("#new-password")).toHaveCount(0);
  await expectUnloadGuard(page, false);
  // The rotated cookie and refreshed session suffice; an unnecessary RSC refresh
  // could be cancelled by a queued sibling sign-out (see docs/PLAN.md).
  expect(
    profileReads.requests.filter(
      (request) =>
        request.headers()["rsc"] === "1" && request.headers()["next-router-prefetch"] !== "1",
    ),
  ).toEqual([]);
  await other.close();
});

test("a queued local sign-out wins after a delayed password cookie rotation", async ({
  context,
  page,
  api,
}) => {
  const other = await context.newPage();
  let releasePassword!: () => void;
  const passwordHeld = new Promise<void>((resolve) => {
    releasePassword = resolve;
  });
  const changes = expectRequests(page, "POST", "/api/customer/me/change-password");
  const logouts = expectRequests(other, "POST", "/api/auth/logout");
  api.set({
    "POST /api/customer/me/change-password": async () => {
      await passwordHeld;
      return { passthrough: true };
    },
  });
  try {
    await page.goto("/member/profile");
    await other.goto("/member/orders");
    await page.getByRole("button", { name: "Change password" }).click();
    await page.locator("#current-password").fill("current-pass");
    await page.locator("#new-password").fill("Replacement-pass1");
    await page.locator("#confirm-password").fill("Replacement-pass1");
    await page.getByRole("button", { name: "Update password" }).click();
    await changes.toHaveCount(1);
    await other.getByRole("button", { name: "Account", exact: true }).click();
    await other.getByRole("button", { name: "Sign out", exact: true }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(other.getByRole("button", { name: "Signing out…" })).toBeDisabled();
    await logouts.toHaveCount(0);
    releasePassword();
    await logouts.toHaveCount(1);
    await expect(other).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/\/login/);
    expect(await sessionCookie(context)).toBeUndefined();
  } finally {
    releasePassword();
    await other.close();
  }
});
