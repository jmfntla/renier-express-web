import {
  test,
  expect,
  expectInteractive,
  expectRequests,
  factories,
  sessionCookie,
  signInAs,
} from "./support";

type Profile = Awaited<ReturnType<typeof signInAs>>;
let member: Profile;
const session = (overrides: Partial<Profile> = {}) => ({
  json: { profile: factories.profile({ ...member, ...overrides }) },
});

test.beforeEach(async ({ page, context }) => {
  member = await signInAs(context);
  await page.goto("/member/profile");
  await expectInteractive(page.getByLabel("Full name", { exact: true }));
});

test("lost profile response stays locked until a fresh read, without repeating the write", async ({
  page,
  api,
}, info) => {
  const writes = expectRequests(page, "PATCH", "/api/customer/me/profile");
  api.set({ "PATCH /api/customer/me/profile": { abort: "failed" } });
  await page.getByLabel("Full name", { exact: true }).fill("Updated Member");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  const details = page.getByRole("region", { name: "Your details" });
  await expect(
    details.getByText("We couldn't confirm whether your details were saved."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  await page
    .getByRole("button", { name: "Save changes", exact: true })
    .locator("xpath=ancestor::form")
    .evaluate((form) =>
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );
  await page.screenshot({ path: info.outputPath("profile-unconfirmed.png"), fullPage: true });
  api.set({
    "GET /api/auth/session": { status: 503, json: { message: "Could not check saved details." } },
  });
  await details.getByRole("button", { name: "Check if it was saved" }).click();
  await expect(
    details.getByText("We couldn't check. Try again when you're back online."),
  ).toBeVisible();
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Updated Member");
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  api.set({ "GET /api/auth/session": session({ fullName: "Updated Member" }) });
  await details.getByRole("button", { name: "Check if it was saved" }).click();
  await expect(details.getByText("Your details were saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
  expect(writes.count).toBe(1);
});

test("a lost profile response that a fresh read shows unsaved unlocks the form", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "PATCH", "/api/customer/me/profile");
  api.set({ "PATCH /api/customer/me/profile": { abort: "failed" } });
  await page.getByLabel("Full name", { exact: true }).fill("Updated Member");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByRole("button", { name: "Check if it was saved" }).click();
  await expect(
    page.getByText("Your change wasn't saved. Check the details and try again."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
  expect(writes.count).toBe(1);
});

test("unreadable email request reconciles against the pending address", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/customer/me/change-email");
  api.set({
    "POST /api/customer/me/change-email": {
      status: 200,
      contentType: "text/html",
      body: "unreadable",
    },
  });
  await page.getByRole("button", { name: "Change email" }).click();
  await page.getByLabel(/^New email/).fill("New@Example.invalid");
  await page.locator("#email-password").fill("current-pass");
  await page.getByRole("button", { name: "Send confirmation code" }).click();
  await expect(page.getByRole("button", { name: "Send confirmation code" })).toBeDisabled();
  api.set({ "GET /api/auth/session": session({ pendingEmail: "new@example.invalid" }) });
  await page.getByRole("button", { name: "Check if it was saved" }).click();
  await expect(page.getByText(/Step 2 of 2/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm new email" })).toBeEnabled();
  await expect(page.getByText("new@example.invalid", { exact: true })).toBeVisible();
  expect(writes.count).toBe(1);
});

test("changing email sends a code, then confirms it and updates the account", async ({
  page,
  api,
}, info) => {
  const requests = expectRequests(page, "POST", "/api/customer/me/change-email");
  let current = session();
  api.set({
    "POST /api/customer/me/change-email": {
      json: {
        message: "Enter the 6-digit code we sent to new@example.invalid to finish the change.",
        pendingEmail: "new@example.invalid",
      },
    },
    "GET /api/auth/session": () => current,
  });
  await page.getByRole("button", { name: "Change email" }).click();
  await page.getByLabel(/^New email/).fill("member@example.invalid");
  await page.locator("#email-password").fill("current-pass");
  await page.getByRole("button", { name: "Send confirmation code" }).click();
  await expect(page.getByText("Use a different email from your current one.")).toBeVisible();
  expect(requests.count).toBe(0);

  current = session({ pendingEmail: "new@example.invalid" });
  await page.getByLabel(/^New email/).fill("new@example.invalid");
  await page.getByRole("button", { name: "Send confirmation code" }).click();
  await expect(
    page.getByText("Enter the 6-digit code we sent to new@example.invalid", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText(/Step 2 of 2/)).toBeVisible();
  await requests.toHaveBodies([
    { newEmail: "new@example.invalid", currentPassword: "current-pass" },
  ]);

  const codes = expectRequests(page, "POST", "/api/customer/me/change-email/confirm");
  api.set({
    "POST /api/customer/me/change-email/confirm": () => {
      if (codes.count === 1)
        return {
          status: 400,
          json: { message: "That code is incorrect or has expired. Request a new one." },
        };
      current = session({ email: "new@example.invalid", pendingEmail: null });
      return { json: { message: "Email updated successfully", email: "new@example.invalid" } };
    },
  });
  await page.getByRole("button", { name: "Confirm new email" }).click();
  await expect(page.getByText("Enter the 6-digit code from your email.")).toBeVisible();
  await page.screenshot({ path: info.outputPath("email-confirm.png"), fullPage: true });
  await page.getByLabel(/^6-digit code/).fill("654321");
  await page.getByRole("button", { name: "Confirm new email" }).click();
  await expect(
    page.getByText("That code is incorrect or has expired. Request a new one."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm new email" }).click();
  await expect(page.getByText("Email updated.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change email" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sign-in and security" })).toContainText(
    "new@example.invalid",
  );
  await codes.toHaveBodies([{ code: "654321" }, { code: "654321" }]);
});

test("a pending email change shows on load and can be cancelled", async ({
  page,
  context,
  api,
}) => {
  // Leave the beforeEach page first, or it reloads itself when the account changes.
  await page.goto("about:blank");
  member = await signInAs(context, "pendingEmail");
  await page.goto("/member/profile");
  await expectInteractive(page.getByRole("button", { name: "Cancel email change" }));
  await expect(page.getByText(/Step 2 of 2/)).toBeVisible();
  const cancels = expectRequests(page, "DELETE", "/api/customer/me/change-email");
  api.set({
    "DELETE /api/customer/me/change-email": { json: { message: "Email change cancelled." } },
    "GET /api/auth/session": session({ pendingEmail: null }),
  });
  await page.getByRole("button", { name: "Cancel email change" }).click();
  await expect(page.getByText("Email change cancelled.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change email" })).toBeVisible();
  expect(cancels.count).toBe(1);
});

test("uncertain password response clears secrets and offers sign-in without another password write", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/me/change-password");
  api.set({
    "POST /api/customer/me/change-password": { status: 503, json: { message: "Unavailable" } },
  });
  await page.getByRole("button", { name: "Change password" }).click();
  await page.locator("#current-password").fill("current-pass");
  await page.locator("#new-password").fill("Replacement-pass1");
  await page.locator("#confirm-password").fill("Replacement-pass1");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText(/Your password may have changed/)).toBeVisible();
  // The form with the passwords is gone; nothing can send it again.
  await expect(page.getByRole("button", { name: "Update password" })).toHaveCount(0);
  await expect(page.locator("#current-password")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check if it was saved" })).toHaveCount(0);
  // Signs this browser out first, so Sign in checks the new password.
  await page.getByRole("button", { name: "Sign in again", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fmember%2Fprofile/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  expect(writes.count).toBe(1);
});

test("repeated profile submissions send one request and failure unlocks correction", async ({
  page,
  api,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const writes = expectRequests(page, "PATCH", "/api/customer/me/profile");
  api.set({
    "PATCH /api/customer/me/profile": async () => {
      await held;
      return { status: 400, json: { message: "Please check the mobile number." } };
    },
  });
  await page.getByLabel("Full name", { exact: true }).fill("Updated Member");
  const form = page
    .getByRole("button", { name: "Save changes", exact: true })
    .locator("xpath=ancestor::form");
  try {
    await form.evaluate((element) => {
      element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await writes.toHaveCount(1);
    await expect(page.getByRole("button", { name: "Saving…", exact: true })).toBeDisabled();
    release();
    await expect(page.getByText("Please check the mobile number.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeEnabled();
    await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Updated Member");
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await writes.toHaveCount(2);
  } finally {
    release();
  }
});

test("password mismatch focuses and describes confirmation without sending a request", async ({
  page,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/me/change-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await page.locator("#current-password").fill("current-pass");
  await page.locator("#new-password").fill("Replacement-pass1");
  const confirm = page.locator("#confirm-password");
  await confirm.fill("different-pass");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await expect(confirm).toHaveAccessibleDescription("Passwords do not match.");
  expect(writes.count).toBe(0);
  await confirm.fill("Replacement-pass1");
  await expect(confirm).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByText("Passwords do not match.")).toHaveCount(0);
});

test("failed email update preserves entered values and the existing session", async ({
  page,
  context,
  api,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/me/change-email");
  api.set({
    "POST /api/customer/me/change-email": {
      status: 400,
      json: { message: "Current password is incorrect." },
    },
  });
  await page.getByRole("button", { name: "Change email" }).click();
  await page.getByLabel(/^New email/).fill("new@example.invalid");
  await page.locator("#email-password").fill("incorrect-pass");
  await page.getByRole("button", { name: "Send confirmation code" }).click();
  await expect(page.getByText("Current password is incorrect.", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/^New email/)).toHaveValue("new@example.invalid");
  await expect(page.locator("#email-password")).toHaveValue("incorrect-pass");
  await expect(page.getByRole("button", { name: "Send confirmation code" })).toBeEnabled();
  await writes.toHaveBodies([
    { newEmail: "new@example.invalid", currentPassword: "incorrect-pass" },
  ]);
  expect((await sessionCookie(context))?.value).toBe(member.id);
});

test("personal details save a changed mobile number in the backend's format", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "PATCH", "/api/customer/me/profile");
  api.set({
    "PATCH /api/customer/me/profile": ({ body }) => ({
      json: factories.profile({ ...member, ...(body as object) }),
    }),
  });
  const mobile = page.getByLabel("Mobile number", { exact: true });
  await mobile.fill("0917 12");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(mobile).toHaveAttribute("aria-invalid", "true");
  await expect(mobile).toHaveAccessibleDescription(
    "Enter an 11-digit mobile number starting with 09.",
  );
  expect(writes.count).toBe(0);
  await mobile.fill("+63 917-123-4567");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Your details were saved.", { exact: true })).toBeVisible();
  await writes.toHaveBodies([{ fullName: "Test Member", contactNumber: "09171234567" }]);
});
