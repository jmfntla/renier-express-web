// The terms gate (renier-express ec8d1e6, app.dart and terms_update_screen.dart):
// a member who has not accepted the current terms reaches only the terms
// update page, the Terms of Service and the Privacy Policy until they accept.
import {
  test,
  expect,
  expectRequests,
  factories,
  setAccountFields,
  signInAs,
  type Account,
} from "./support";
import { CURRENT_TERMS_VERSION } from "@/lib/content/legal";
import type { BrowserContext } from "@playwright/test";

const OUTDATED = "These terms have changed. Please review the latest version.";

async function signInNeedingTerms(context: BrowserContext, account: Account = "approved") {
  const fields = { termsAcceptanceRequired: true, currentTermsVersion: CURRENT_TERMS_VERSION };
  const profile = await signInAs(context, account, { profile: fields });
  // What the fixture backend's /me returns once the member has accepted.
  const accepted = {
    ...(account === "pending" ? { registrationStatus: "pending" as const } : {}),
    termsAcceptanceRequired: false,
    currentTermsVersion: CURRENT_TERMS_VERSION,
    termsVersionAccepted: CURRENT_TERMS_VERSION,
  };
  return { id: profile.id, fields, accepted };
}

test("a member with new terms reaches only the terms pages until they accept", async ({
  page,
  context,
  api,
}) => {
  const { id, accepted } = await signInNeedingTerms(context);
  const acceptances = expectRequests(page, "POST", "/api/customer/me/accept-terms");
  api.set({
    "POST /api/customer/me/accept-terms": async () => {
      await setAccountFields(id, accepted);
      return { json: factories.profile({ id, ...accepted }) };
    },
  });

  await page.goto("/member/orders");
  await expect(page).toHaveURL("/member/terms-update?returnTo=%2Fmember%2Forders");
  await expect(page.getByRole("heading", { name: "Updated terms", level: 1 })).toBeVisible();
  // No member navigation while nothing else is reachable.
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  const document = page.getByRole("article", { name: "Terms of Service" });
  await expect(document.getByRole("heading", { name: "1. Acceptance of terms" })).toBeVisible();
  await expect(document.getByText("Version 11 November 2026")).toBeVisible();

  for (const path of [
    "/member",
    "/member/profile",
    "/member/bookings/new",
    "/help-faqs",
    "/contact-support",
    "/delivery-guidelines",
  ]) {
    await page.goto(path);
    await expect(page, `${path} is behind the terms gate`).toHaveURL(/\/member\/terms-update/);
  }
  for (const [path, title] of [
    ["/privacy-policy", "Privacy Policy"],
    ["/terms-of-service", "Terms of Service"],
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  }

  await page.goto("/member/orders");
  await page.getByRole("main").getByRole("link", { name: "Privacy Policy" }).first().click();
  await expect(page).toHaveURL("/privacy-policy");
  await page.goBack();
  await page.getByRole("button", { name: "I accept" }).click();
  await expect(page).toHaveURL("/member/orders");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await acceptances.toHaveBodies([{ version: CURRENT_TERMS_VERSION }]);
  // Nothing is waiting any more, so the page sends the member on.
  await page.goto("/member/terms-update");
  await expect(page).toHaveURL("/member");
});

test("a 409 reloads the current terms instead of stopping the member", async ({
  page,
  context,
  api,
}) => {
  const { id, accepted } = await signInNeedingTerms(context);
  const acceptances = expectRequests(page, "POST", "/api/customer/me/accept-terms");
  let answers = 0;
  api.set({
    "POST /api/customer/me/accept-terms": async () => {
      answers += 1;
      if (answers === 1) return { status: 409, json: { message: OUTDATED, code: "UPSTREAM" } };
      await setAccountFields(id, accepted);
      return { json: factories.profile({ id, ...accepted }) };
    },
  });
  const reads = expectRequests(page, "GET", "/member/terms-update");

  await page.goto("/member/terms-update");
  await page.getByRole("button", { name: "I accept" }).click();
  await expect(page.getByRole("status").filter({ hasText: OUTDATED })).toBeVisible();
  // The account's terms were read again, and they are still the ones shown.
  await expect.poll(() => reads.count).toBeGreaterThan(1);
  await expect(page.getByRole("button", { name: "I accept" })).toBeEnabled();
  await page.getByRole("button", { name: "I accept" }).click();
  await expect(page).toHaveURL("/member");
  await acceptances.toHaveBodies([
    { version: CURRENT_TERMS_VERSION },
    { version: CURRENT_TERMS_VERSION },
  ]);
});

test("terms newer than this website's are not accepted unseen", async ({ page, context, api }) => {
  const { id, fields } = await signInNeedingTerms(context);
  const acceptances = expectRequests(page, "POST", "/api/customer/me/accept-terms");
  api.set({
    // The backend moved to a version this website does not carry yet.
    "POST /api/customer/me/accept-terms": async () => {
      await setAccountFields(id, { ...fields, currentTermsVersion: "2099-01-01" });
      return { status: 409, json: { message: OUTDATED, code: "UPSTREAM" } };
    },
  });
  await page.goto("/member/terms-update");
  await page.getByRole("button", { name: "I accept" }).click();
  await expect(page.getByRole("status").filter({ hasText: OUTDATED })).toBeVisible();
  await expect(
    page.getByText("A newer version of this page is needed to review the updated terms."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "I accept" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reload page" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(acceptances.count).toBe(1);
});

test("a member waiting for approval accepts new terms too", async ({ page, context, api }) => {
  const { id, accepted } = await signInNeedingTerms(context, "pending");
  api.set({
    "POST /api/customer/me/accept-terms": async () => {
      await setAccountFields(id, accepted);
      return { json: factories.profile({ id, ...accepted }) };
    },
  });
  await page.goto("/member");
  await expect(page).toHaveURL("/member/terms-update?returnTo=%2Fmember");
  await page.getByRole("button", { name: "I accept" }).click();
  await expect(page).toHaveURL("/member");
  await expect(page.getByRole("heading", { name: "We're checking your membership" })).toBeVisible();
});

test("signing out is the other way off the terms page", async ({ page, context }) => {
  await signInNeedingTerms(context);
  await page.goto("/member/terms-update");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login(\?|$)/);
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
});
