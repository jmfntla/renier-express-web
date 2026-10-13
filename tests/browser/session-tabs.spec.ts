import { test, expect } from "@playwright/test";

test("sign-out dialog restores keyboard focus and stays open during a pending request", async ({
  page,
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
  let requests = 0;
  await page.route("**/api/auth/logout", async (route) => {
    requests++;
    await held;
    await route.fulfill({
      status: 503,
      json: { message: "Sign out could not be completed. Try again." },
    });
  });
  try {
    await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect.poll(() => requests).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Stay signed in" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Signing out..." })).toBeDisabled();
    release();
    await expect(dialog.getByRole("alert")).toContainText("Sign out could not be completed");
    await expect(dialog.getByRole("button", { name: "Stay signed in" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    expect(requests).toBe(1);
  } finally {
    release();
  }
});

test.beforeEach(async ({ context }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-tabs",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await context.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await context.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false } }),
  );
});
test("signing out clears the other tab and back navigation cannot restore member data", async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  await page.goto("/member/orders");
  await other.goto("/member/profile");
  await other
    .getByRole("navigation", { name: "Customer navigation" })
    .getByRole("link", { name: "Orders", exact: true })
    .click();
  await expect(other.getByRole("heading", { name: "Orders", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(other).toHaveURL(/\/login/);
  expect((await context.cookies()).some((cookie) => cookie.name === "renier-session-dev")).toBe(
    false,
  );
  await other.goBack();
  await expect(other.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await expect(other.getByRole("navigation", { name: "Customer navigation" })).toHaveCount(0);
  await other.close();
});

test("password replacement refreshes the second tab with the new HttpOnly cookie", async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  let newCookieRead = false;
  await context.route("**/api/customer/bookings?*", (route) => {
    if (route.request().headers().cookie?.includes("fixture-replaced")) newCookieRead = true;
    return route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 20, hasMore: false } });
  });
  await page.goto("/member/profile");
  await other.goto("/member/orders");
  await expect(other.getByRole("heading", { name: "Orders", exact: true })).toBeVisible();
  await page.route("**/api/customer/me/change-password", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      currentPassword: "current-pass",
      newPassword: "Replacement-pass1",
    });
    return route.fulfill({
      headers: {
        "content-type": "application/json",
        "set-cookie": "renier-session-dev=fixture-replaced; Path=/; HttpOnly; SameSite=Lax",
      },
      body: JSON.stringify({ message: "Password updated" }),
    });
  });
  await page.locator("#current-password").fill("current-pass");
  await page.getByLabel("New password", { exact: true }).fill("Replacement-pass1");
  await page.getByLabel("Confirm new password", { exact: true }).fill("Replacement-pass1");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect.poll(() => newCookieRead).toBe(true);
  await expect(other.getByRole("heading", { name: "Orders", exact: true })).toBeVisible();
  expect(
    (await context.cookies()).find((cookie) => cookie.name === "renier-session-dev"),
  ).toMatchObject({ value: "fixture-replaced", httpOnly: true });
  expect(await other.evaluate(() => document.cookie)).not.toContain("fixture-replaced");
  await other.close();
});

test("a queued local sign-out wins after a delayed password cookie rotation", async ({
  context,
  page,
}) => {
  const other = await context.newPage();
  let releasePassword!: () => void;
  const passwordHeld = new Promise<void>((resolve) => {
    releasePassword = resolve;
  });
  let passwordRequests = 0;
  let logoutRequests = 0;
  await page.route("**/api/customer/me/change-password", async (route) => {
    passwordRequests += 1;
    await passwordHeld;
    await route.fulfill({
      headers: {
        "content-type": "application/json",
        "set-cookie": "renier-session-dev=fixture-replaced; Path=/; HttpOnly; SameSite=Lax",
      },
      body: JSON.stringify({ message: "Password updated" }),
    });
  });
  await other.route("**/api/auth/logout", async (route) => {
    logoutRequests += 1;
    await route.fulfill({
      headers: {
        "content-type": "application/json",
        "set-cookie": "renier-session-dev=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
      },
      body: JSON.stringify({ success: true }),
    });
  });
  try {
    await page.goto("/member/profile");
    await other.goto("/member/orders");
    await page.locator("#current-password").fill("current-pass");
    await page.getByLabel("New password", { exact: true }).fill("Replacement-pass1");
    await page.getByLabel("Confirm new password", { exact: true }).fill("Replacement-pass1");
    await page.getByRole("button", { name: "Update password" }).click();
    await expect.poll(() => passwordRequests).toBe(1);
    await other.getByRole("button", { name: "Account", exact: true }).click();
    await other.getByRole("button", { name: "Sign out", exact: true }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(other.getByRole("button", { name: "Signing out..." })).toBeDisabled();
    await expect.poll(() => logoutRequests).toBe(0);
    releasePassword();
    await expect.poll(() => logoutRequests).toBe(1);
    await expect(other).toHaveURL(/\/login/);
    await expect(page).toHaveURL(/\/login/);
    expect((await context.cookies()).some((cookie) => cookie.name === "renier-session-dev")).toBe(
      false,
    );
  } finally {
    releasePassword();
    await other.close();
  }
});
