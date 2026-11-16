import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextResponse } from "next/server";
import {
  profileSchema,
  type MemberProfile,
  memberDestination,
  safeReturnTo,
} from "@/lib/api/contracts";
import { ApiError, upstream } from "./http";
import { serverEnvironment } from "./env";

export function sessionCookieName() {
  return serverEnvironment().secure ? "__Host-renier-session" : "renier-session-dev";
}
export function setSession(response: NextResponse, token: string, expiresAt: number) {
  if (expiresAt * 1000 <= Date.now())
    throw new ApiError(502, "The sign-in session has expired. Please try again.");
  response.cookies.set(sessionCookieName(), token, {
    httpOnly: true,
    secure: serverEnvironment().secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresAt * 1000),
  });
}
export function clearSession(response: NextResponse) {
  response.cookies.set(sessionCookieName(), "", {
    httpOnly: true,
    secure: serverEnvironment().secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
export async function resolveSession(token: string | undefined) {
  if (!token) throw new ApiError(401, "Please sign in to continue.", "SESSION_EXPIRED");
  let profile: MemberProfile;
  try {
    profile = await upstream("/me", profileSchema, { token });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      throw new ApiError(401, "Your session has expired. Please sign in again.", "SESSION_EXPIRED");
    throw error;
  }
  if (profile.role !== "member")
    throw new ApiError(
      403,
      "This website is for members. Please use the mobile app for admin or rider access.",
      "NON_MEMBER",
    );
  if (!profile.isActive) throw new ApiError(401, "Your account is suspended.", "SESSION_EXPIRED");
  return { token, profile };
}
export const pageSession = cache(async () => {
  const token = (await cookies()).get(sessionCookieName())?.value;
  return resolveSession(token);
});
/** The page a member must accept new terms on (renier-express app.dart /account/terms-update). */
export const TERMS_UPDATE_PATH = "/member/terms-update";

/** The terms update page, with the page the member was going to. */
export function termsUpdateHref(returnTo: string) {
  const destination = safeReturnTo(returnTo);
  if (new URL(destination, "https://local.invalid").pathname === TERMS_UPDATE_PATH)
    return TERMS_UPDATE_PATH;
  return `${TERMS_UPDATE_PATH}?returnTo=${encodeURIComponent(destination)}`;
}

/** Exact shared account pages; every other rejected-member destination stays denied. */
export function isRejectedSharedPage(path: string) {
  const pathname = new URL(path, "https://local.invalid").pathname;
  return ["/member/profile", "/member/delete-account", TERMS_UPDATE_PATH].includes(pathname);
}

/**
 * The signed-in member for a page under /member. As in the app's router, a
 * member who has to accept new terms reaches only the terms update page (the
 * public Terms of Service and Privacy Policy stay open) until they accept,
 * whatever their approval state. `termsUpdate` is set by that page alone.
 */
export async function requirePageSession(
  path = "/member",
  allowPending = false,
  { termsUpdate = false } = {},
) {
  let session;
  try {
    session = await pageSession();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status))
      redirect(`/login?returnTo=${encodeURIComponent(path)}`);
    throw error; // An outage is not an empty account or an invalid password.
  }
  if (session.profile.termsAcceptanceRequired === true) {
    if (!termsUpdate) redirect(termsUpdateHref(path));
    return session;
  }
  if (session.profile.registrationStatus === "rejected") {
    if (isRejectedSharedPage(path)) return session;
    redirect(memberDestination(session.profile));
  }
  if (!allowPending && session.profile.registrationStatus !== "approved") redirect("/member");
  return session;
}

/**
 * The signed-in member, or undefined for a visitor (or when the session cannot
 * be checked). For pages that show either shell; never use it to authorize.
 */
export async function optionalPageSession() {
  try {
    const token = (await cookies()).get(sessionCookieName())?.value;
    if (!token) return undefined;
    return await pageSession();
  } catch {
    return undefined;
  }
}

/** Sends a signed-in member away from Sign in, Register and Reset password. */
export async function redirectSignedIn() {
  const session = await optionalPageSession();
  if (session) redirect(memberDestination(session.profile));
}

/**
 * For public pages other than the Terms of Service and Privacy Policy: a
 * signed-in member who has to accept new terms goes to the terms update page
 * first, as the app's router sends them.
 */
export async function redirectWhileTermsPending() {
  const session = await optionalPageSession();
  if (session?.profile.termsAcceptanceRequired === true) redirect(TERMS_UPDATE_PATH);
}
