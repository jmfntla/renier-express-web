// Fixture sessions. The test server's preload (tests/fixtures/upstream.cjs)
// answers /me for any "fixture-*" token, and the token prefix picks the account.
import { randomUUID } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import type { z } from "zod";
import type { profileSchema } from "@/lib/api/contracts";
import { FIXTURE_CONTROL, SESSION_COOKIE } from "./constants";
import * as factories from "./factories";

type ProfileFields = Partial<z.input<typeof profileSchema>>;

export const ACCOUNT_PREFIXES = {
  /** Approved, email confirmed, onboarding done. */
  approved: "fixture-member-",
  /** Registration waiting for approval. */
  pending: "fixture-review-",
  /** Registration refused, with a reason. */
  rejected: "fixture-rejected-",
  /** Approved, but has not finished or skipped the delivery guide. */
  onboarding: "fixture-onboarding-",
  /** Approved, email not confirmed. */
  unconfirmed: "fixture-unconfirmed-",
  /** Approved, waiting to confirm a new email address. */
  pendingEmail: "fixture-pending-email-",
} as const;
export type Account = keyof typeof ACCOUNT_PREFIXES;

const ACCOUNT_FIELDS: Record<Account, ProfileFields> = {
  approved: {},
  pending: { registrationStatus: "pending" },
  rejected: {
    registrationStatus: "rejected",
    rejectionReason: "The DCPH ID photo could not be read. Register again with a clear photo.",
  },
  onboarding: { onboardingCompletedAt: null },
  unconfirmed: { emailVerifiedAt: null },
  pendingEmail: { pendingEmail: "new@example.invalid" },
};

/** Changes what the fixture server's /me returns for one account from now on. */
export async function setAccountFields(id: string, fields: ProfileFields) {
  const response = await fetch(`${FIXTURE_CONTROL}/accounts/${id}`, {
    method: "PUT",
    body: JSON.stringify(fields),
  });
  if (response.status !== 204) throw new Error(`Fixture control refused ${id}: ${response.status}`);
}

/** Session tokens the fixture server received for an account, oldest first. */
export async function tokensSeen(id: string): Promise<string[]> {
  const response = await fetch(`${FIXTURE_CONTROL}/accounts/${id}`);
  return (await response.json()).tokens;
}

/**
 * Signs the context in as a fixture account and returns the profile the website
 * will see. Each call gets its own account unless `id` is given; an `id` must
 * start with "fixture-" and carries its own prefix rules.
 */
export async function signInAs(
  context: BrowserContext,
  account: Account = "approved",
  options: { id?: string; profile?: ProfileFields } = {},
) {
  const id = options.id ?? `${ACCOUNT_PREFIXES[account]}${randomUUID().slice(0, 8)}`;
  if (options.profile) await setAccountFields(id, options.profile);
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: id,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  return factories.profile({ ...ACCOUNT_FIELDS[account], ...options.profile, id });
}

export async function sessionCookie(context: BrowserContext) {
  return (await context.cookies()).find((cookie) => cookie.name === SESSION_COOKIE);
}
