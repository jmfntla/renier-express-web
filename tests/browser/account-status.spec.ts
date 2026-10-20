// Account states (WEB-AUTH-02, 08, 09) and what sign-in leaves in the browser (WEB-SEC-04).
import {
  test,
  expect,
  expectRequests,
  FIXTURE_PASSWORD,
  sessionCookie,
  setAccountFields,
  signInAs,
} from "./support";
import type { Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(FIXTURE_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a pending registration sees its status and Profile only, and Check status opens Home after approval", async ({
  page,
  context,
  api,
}) => {
  const member = await signInAs(context, "pending");
  await page.goto("/member");
  await expect(page.getByRole("heading", { name: "Registration submitted" })).toBeVisible();
  // No page links and no order search while pending; the bell stays.
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search orders" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Notifications/ })).toBeVisible();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(page.locator("#account-menu").getByRole("link", { name: "Profile" })).toBeVisible();
  await page.keyboard.press("Escape");
  for (const path of ["/member/orders", "/member/bookings/new", "/member/saved-addresses"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/member$/);
  }

  // A failed check shows the reason and allows another try.
  const checks = expectRequests(page, "GET", "/api/auth/session");
  api.set({
    "GET /api/auth/session": { status: 503, json: { message: "Status check unavailable." } },
  });
  const check = page.getByRole("button", { name: "Check status" });
  await check.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Status check unavailable.");
  await expect(check).toBeEnabled();

  // Approved: the check is held to show its busy state, then Home opens.
  await setAccountFields(member.id, { registrationStatus: "approved" });
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.set({
    "GET /api/auth/session": async () => {
      await held;
      return { passthrough: true };
    },
  });
  const before = checks.count;
  await check.click();
  await expect(page.getByRole("button", { name: "Checking..." })).toBeDisabled();
  release();
  await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Orders", exact: true }),
  ).toBeVisible();
  expect(checks.count).toBeGreaterThan(before);
});

test("a rejected registration sees the reason and can sign out", async ({ page, context }) => {
  await signInAs(context, "rejected");
  await page.goto("/member/orders");
  await expect(page).toHaveURL(/\/account-status\/rejected$/);
  await expect(page.getByRole("heading", { name: "Registration not approved" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText(
    "The DCPH ID photo could not be read. Register again with a clear photo.",
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await sessionCookie(context)).toBeUndefined();
});

test("a rejected registration without a reason sees the general explanation", async ({
  page,
  context,
}) => {
  await signInAs(context, "rejected", { profile: { rejectionReason: null } });
  await page.goto("/member");
  await expect(page.getByRole("main")).toContainText(
    "Your membership could not be verified. Please contact the Renier Express team",
  );
});

test("the account status page sends approved members Home and signed-out visitors to sign in", async ({
  page,
  context,
}) => {
  await page.goto("/account-status/rejected");
  await expect(page).toHaveURL(/\/login$/);
  await signInAs(context);
  await page.goto("/account-status/rejected");
  await expect(page).toHaveURL(/\/member$/);
});

test("sign-in routes rejected members to their status and refuses suspended and rider accounts", async ({
  page,
  context,
}) => {
  await signIn(page, "rejected@example.invalid");
  await expect(page).toHaveURL(/\/account-status\/rejected$/);
  await expect(page.getByRole("heading", { name: "Registration not approved" })).toBeVisible();
  await context.clearCookies();

  await signIn(page, "suspended@example.invalid");
  await expect(page.locator('.notice[role="alert"]')).toContainText("Your account is suspended.");
  await expect(page).toHaveURL(/\/login$/);
  expect(await sessionCookie(context)).toBeUndefined();

  await signIn(page, "rider@example.invalid");
  await expect(page.locator('.notice[role="alert"]')).toContainText(
    "This website is for members. Please use the mobile app for admin or rider access.",
  );
  expect(await sessionCookie(context)).toBeUndefined();
});

test("a suspended member's existing session returns to sign-in", async ({ page, context }) => {
  await signInAs(context, "approved", { id: "fixture-suspended-session" });
  await page.goto("/member/orders");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fmember%2Forders$/);
});

test("signing in keeps the session token and account details out of browser storage", async ({
  page,
  context,
}) => {
  await signIn(page, "member@example.invalid");
  await expect(page).toHaveURL(/\/member$/);
  const cookie = await sessionCookie(context);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  const secrets = [cookie!.value, "member@example.invalid", "Test Member", "09123456789"];
  for (const path of ["/member", "/member/orders", "/member/profile"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    const stored = await page.evaluate(() => {
      const read = (storage: Storage) =>
        Object.keys(storage).map((key) => `${key}=${storage.getItem(key)}`);
      return [...read(localStorage), ...read(sessionStorage), document.cookie].join("\n");
    });
    for (const secret of secrets) expect(stored, `${path} browser storage`).not.toContain(secret);
  }
});
