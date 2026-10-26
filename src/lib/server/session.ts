import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextResponse } from "next/server";
import { profileSchema, type MemberProfile, memberDestination } from "@/lib/api/contracts";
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
export async function requirePageSession(path = "/member", allowPending = false) {
  let session;
  try {
    session = await pageSession();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status))
      redirect(`/login?returnTo=${encodeURIComponent(path)}`);
    throw error; // An outage is not an empty account or an invalid password.
  }
  if (session.profile.registrationStatus === "rejected")
    redirect(memberDestination(session.profile));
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
