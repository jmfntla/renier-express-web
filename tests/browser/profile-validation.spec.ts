import { test, expect } from "@playwright/test";

test("lost profile response stays locked until a fresh read matches, without repeating the write", async ({
  page,
}, info) => {
  let writes = 0;
  await page.route("**/api/customer/me/profile", (route) => {
    writes++;
    return route.abort("failed");
  });
  await page.getByLabel("Full name", { exact: true }).fill("Updated Member");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  const recovery = page.getByRole("region", { name: "Change not confirmed" });
  await expect(recovery).toBeFocused();
  await expect(page.getByRole("button", { name: "Update email" })).toBeDisabled();
  await page
    .getByRole("button", { name: "Save changes", exact: true })
    .locator("..")
    .evaluate((form) =>
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );
  await recovery.getByRole("button", { name: "Check saved details" }).click();
  await expect(
    page.getByText("Your saved details do not yet match this change.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("profile-unconfirmed.png"), fullPage: true });
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ status: 503, json: { message: "Could not check saved details." } }),
  );
  await recovery.getByRole("button", { name: "Check saved details" }).click();
  await expect(page.getByText("Could not check saved details.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Updated Member");
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        profile: {
          id: "fixture-profile-validation",
          fullName: "Updated Member",
          contactNumber: "09123456789",
          email: "member@example.invalid",
          role: "member",
          registrationStatus: "approved",
          isActive: true,
          createdAt: "2026-09-01T00:00:00Z",
        },
      },
    }),
  );
  await recovery.getByRole("button", { name: "Check saved details" }).click();
  await expect(
    page.getByText("Your saved details match the change. You can continue editing."),
  ).toBeVisible();
  await expect(
    page.getByText("Your saved details match the change. You can continue editing.").locator(".."),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
  expect(writes).toBe(1);
});

test("unreadable email response reconciles the normalized saved email", async ({ page }) => {
  let writes = 0;
  await page.route("**/api/customer/me/change-email", (route) => {
    writes++;
    return route.fulfill({ status: 200, contentType: "text/html", body: "unreadable" });
  });
  await page.getByLabel("New email", { exact: true }).fill("New@Example.invalid");
  await page.locator("#email-password").fill("current-pass");
  await page.getByRole("button", { name: "Update email" }).click();
  await expect(page.getByRole("button", { name: "Update password" })).toBeDisabled();
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({
      json: {
        profile: {
          id: "fixture-profile-validation",
          fullName: "Test Member",
          contactNumber: "09123456789",
          email: "new@example.invalid",
          role: "member",
          registrationStatus: "approved",
          isActive: true,
          createdAt: "2026-09-01T00:00:00Z",
        },
      },
    }),
  );
  await page.getByRole("button", { name: "Check saved details" }).click();
  await expect(page.getByRole("button", { name: "Update email" })).toBeEnabled();
  await expect(page.getByLabel("New email", { exact: true })).toHaveValue("");
  await expect(page.locator("#email-password")).toHaveValue("");
  await expect(page.getByText("new@example.invalid", { exact: true }).first()).toBeVisible();
  expect(writes).toBe(1);
});

test("uncertain password response clears secrets and offers sign-in without another password write", async ({
  page,
}) => {
  let writes = 0;
  await page.route("**/api/customer/me/change-password", (route) => {
    writes++;
    return route.fulfill({ status: 503, json: { message: "Unavailable" } });
  });
  await page.locator("#current-password").fill("current-pass");
  await page.getByLabel("New password", { exact: true }).fill("Replacement-pass1");
  await page.getByLabel("Confirm new password", { exact: true }).fill("Replacement-pass1");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("region", { name: "Change not confirmed" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Update password" })).toBeDisabled();
  await expect(page.locator("#current-password")).toHaveValue("");
  await expect(page.getByLabel("New password", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Confirm new password", { exact: true })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Check saved details" })).toHaveCount(0);
  await page.getByRole("link", { name: "Sign in again", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fmember%2Fprofile/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  expect(writes).toBe(1);
});

test("repeated profile submissions send one request and failure unlocks correction", async ({
  page,
}) => {
  let writes = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/customer/me/profile", async (route) => {
    writes++;
    await held;
    await route.fulfill({ status: 400, json: { message: "Please check the mobile number." } });
  });
  await page.getByLabel("Full name", { exact: true }).fill("Updated Member");
  const form = page.getByRole("button", { name: "Save changes", exact: true }).locator("..");
  try {
    await form.evaluate((element) => {
      element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await expect.poll(() => writes).toBe(1);
    await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Update email" })).toBeDisabled();
    release();
    await expect(page.getByText("Please check the mobile number.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
    await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Updated Member");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect.poll(() => writes).toBe(2);
  } finally {
    release();
  }
});

test.beforeEach(async ({ page, context }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-profile-validation",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({ status: 503, json: { message: "Unavailable" } }),
  );
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.goto("/member/profile");
});

test("password mismatch focuses and describes confirmation without sending a request", async ({
  page,
}) => {
  let writes = 0;
  await page.route("**/api/customer/me/change-password", (route) => {
    writes++;
    return route.fulfill({ json: {} });
  });
  await page.locator("#current-password").fill("current-pass");
  await page.getByLabel("New password", { exact: true }).fill("Replacement-pass1");
  const confirm = page.getByLabel("Confirm new password", { exact: true });
  await confirm.fill("different-pass");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await expect(confirm).toHaveAccessibleDescription("Passwords do not match.");
  expect(writes).toBe(0);
  await confirm.fill("Replacement-pass1");
  await expect(confirm).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByText("Passwords do not match.")).toHaveCount(0);
});

test("failed email update preserves entered values and the existing session", async ({
  page,
  context,
}) => {
  let writes = 0;
  await page.route("**/api/customer/me/change-email", (route) => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({
      newEmail: "new@example.invalid",
      currentPassword: "incorrect-pass",
    });
    return route.fulfill({ status: 400, json: { message: "Current password is incorrect." } });
  });
  await page.getByLabel("New email", { exact: true }).fill("new@example.invalid");
  await page.locator("#email-password").fill("incorrect-pass");
  await page.getByRole("button", { name: "Update email" }).click();
  await expect(page.getByText("Current password is incorrect.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("New email", { exact: true })).toHaveValue("new@example.invalid");
  await expect(page.locator("#email-password")).toHaveValue("incorrect-pass");
  await expect(page.getByRole("button", { name: "Update email" })).toBeEnabled();
  expect(writes).toBe(1);
  expect(
    (await context.cookies()).find((cookie) => cookie.name === "renier-session-dev")?.value,
  ).toBe("fixture-profile-validation");
});
