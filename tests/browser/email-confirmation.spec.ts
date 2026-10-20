import { test, expect, expectRequests, factories, signInAs } from "./support";

let member: Awaited<ReturnType<typeof signInAs>>;

test.beforeEach(async ({ context }) => {
  member = await signInAs(context, "unconfirmed");
});

test("an unconfirmed email shows a reminder and is confirmed with the emailed code", async ({
  page,
  api,
}, info) => {
  let session = { profile: member };
  api.set({ "GET /api/auth/session": () => ({ json: session }) });
  await page.goto("/member");
  const notice = page.getByRole("region", { name: "Confirm your email" });
  await expect(notice).toContainText("member@example.invalid");
  // Home's compact reminder opens the code field in place.
  await notice.getByRole("button", { name: "Confirm email" }).click();
  await expect(notice.getByLabel("6-digit code")).toBeFocused();
  await expect(page).toHaveURL(/\/member$/);

  const resends = expectRequests(page, "POST", "/api/customer/me/resend-verification");
  api.set({
    "POST /api/customer/me/resend-verification": () =>
      resends.count === 1
        ? { json: { message: "We sent a new code to member@example.invalid." } }
        : {
            status: 400,
            json: { message: "Wait 42 more seconds before asking for another code." },
          },
  });
  await page.getByRole("button", { name: "Send another code" }).click();
  await expect(page.getByText("We sent a new code to member@example.invalid.")).toBeVisible();
  await page.getByRole("button", { name: "Send another code" }).click();
  await expect(
    page.getByText("Wait 42 more seconds before asking for another code."),
  ).toBeVisible();

  const codes = expectRequests(page, "POST", "/api/customer/me/verify-email");
  api.set({
    "POST /api/customer/me/verify-email": () => {
      if (codes.count === 1)
        return {
          status: 400,
          json: { message: "That code is incorrect or has expired. Request a new one." },
        };
      session = {
        profile: factories.profile({ ...member, emailVerifiedAt: "2026-10-13T00:00:00Z" }),
      };
      return { json: { message: "Email confirmed.", emailVerifiedAt: "2026-10-13T00:00:00Z" } };
    },
  });
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("Enter the 6-digit code from your email.")).toBeVisible();
  await page.getByLabel("6-digit code").fill("111111");
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(
    page.getByText("That code is incorrect or has expired. Request a new one."),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("confirm-email.png"), fullPage: true });
  await page.getByRole("button", { name: "Confirm email" }).click();
  // Success stays on the page and focuses the next heading.
  await expect(page.getByRole("status").filter({ hasText: "Email confirmed." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeFocused();
  await codes.toHaveBodies([{ code: "111111" }, { code: "111111" }]);
  await expect(page.getByRole("region", { name: "Confirm your email" })).toHaveCount(0);
});

test("a confirmed or unknown email shows no reminder", async ({ page, context }) => {
  await signInAs(context);
  await page.goto("/member/profile");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Confirm your email" })).toHaveCount(0);
});
