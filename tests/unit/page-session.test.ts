import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
const state = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.token ? { value: state.token } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
}));
vi.mock("@/lib/server/http", async (original) => ({
  ...(await original<object>()),
  upstream: vi.fn(),
}));
import { ApiError, upstream } from "@/lib/server/http";
import {
  redirectWhileTermsPending,
  requirePageSession,
  termsUpdateHref,
  pageSession,
  setSession,
  resolveSession,
  sessionCookieName,
} from "@/lib/server/session";
import { profile } from "../browser/support/factories";
import { NextResponse } from "next/server";
const member = profile({ id: "member", onboardingCompletedAt: "2026-09-01T00:00:00Z" });
beforeEach(() => {
  state.token = "fixture-token";
  vi.stubEnv("WEB_ORIGIN", "https://web.example.invalid");
  vi.stubEnv("RENIER_API_BASE_URL", "https://api.example.invalid");
  vi.mocked(upstream).mockReset();
  vi.mocked(upstream).mockResolvedValue(member);
});
afterEach(() => vi.unstubAllEnvs());
it("refuses an already expired cookie and selects the development cookie only on localhost", () => {
  expect(() => setSession(new NextResponse(), "token", Math.floor(Date.now() / 1000) - 1)).toThrow(
    "session has expired",
  );
  expect(sessionCookieName()).toBe("__Host-renier-session");
  vi.stubEnv("WEB_ORIGIN", "http://localhost:3002");
  expect(sessionCookieName()).toBe("renier-session-dev");
});
it("requires a token and guards exact return paths while preserving outages", async () => {
  state.token = undefined;
  await expect(requirePageSession()).rejects.toThrow("redirect:/login?returnTo=%2Fmember");
  await expect(requirePageSession("/member/orders?filter=ongoing")).rejects.toThrow(
    "redirect:/login?returnTo=%2Fmember%2Forders%3Ffilter%3Dongoing",
  );
  state.token = "fixture-token";
  vi.mocked(upstream).mockRejectedValueOnce(new ApiError(503, "Unavailable"));
  await expect(requirePageSession()).rejects.toThrow("Unavailable");
  vi.mocked(upstream).mockRejectedValueOnce(new Error("Unexpected"));
  await expect(requirePageSession()).rejects.toThrow("Unexpected");
  vi.mocked(upstream).mockResolvedValueOnce({ ...member, role: "rider" });
  await expect(requirePageSession()).rejects.toThrow("redirect:/login");
});
it("redirects rejected and pending accounts and allows pending profile access explicitly", async () => {
  vi.mocked(upstream).mockResolvedValue({ ...member, registrationStatus: "rejected" });
  await expect(requirePageSession()).rejects.toThrow("redirect:/account-status");
  vi.mocked(upstream).mockResolvedValue({ ...member, registrationStatus: "pending" });
  await expect(requirePageSession()).rejects.toThrow("redirect:/member");
  expect((await requirePageSession("/member/profile", true)).profile.registrationStatus).toBe(
    "pending",
  );
  vi.mocked(upstream).mockResolvedValue(member);
  expect((await pageSession()).token).toBe("fixture-token");
  expect((await requirePageSession()).profile.id).toBe("member");
});
it("reports upstream session expiry and suspended members", async () => {
  vi.mocked(upstream).mockRejectedValueOnce(new ApiError(401, "Backend detail"));
  await expect(resolveSession("fixture-token")).rejects.toMatchObject({
    code: "SESSION_EXPIRED",
    message: "Your session has expired. Please sign in again.",
  });
  vi.mocked(upstream).mockResolvedValueOnce({ ...member, isActive: false });
  await expect(resolveSession("fixture-token")).rejects.toThrow("Your account is suspended.");
});
it("sends a member with new terms to the terms update page before anything else", async () => {
  const gated = { ...member, termsAcceptanceRequired: true, currentTermsVersion: "2026-11-11" };
  for (const registrationStatus of ["approved", "pending", "rejected"] as const) {
    vi.mocked(upstream).mockResolvedValue({ ...gated, registrationStatus });
    await expect(requirePageSession("/member/orders?filter=ongoing")).rejects.toThrow(
      "redirect:/member/terms-update?returnTo=%2Fmember%2Forders%3Ffilter%3Dongoing",
    );
    await expect(requirePageSession("/member/profile", true)).rejects.toThrow(
      "redirect:/member/terms-update?returnTo=%2Fmember%2Fprofile",
    );
    // Only the terms update page itself lets the member through.
    const session = await requirePageSession("/member/terms-update", true, { termsUpdate: true });
    expect(session.profile.registrationStatus).toBe(registrationStatus);
  }
  await expect(redirectWhileTermsPending()).rejects.toThrow("redirect:/member/terms-update");
  // Old responses without the field, and accepted terms, are not gated.
  vi.mocked(upstream).mockResolvedValue({ ...member, termsAcceptanceRequired: false });
  expect((await requirePageSession("/member/orders")).profile.id).toBe("member");
  await expect(redirectWhileTermsPending()).resolves.toBeUndefined();
  vi.mocked(upstream).mockResolvedValue(member);
  expect((await requirePageSession("/member/orders")).profile.id).toBe("member");
  state.token = undefined;
  await expect(redirectWhileTermsPending()).resolves.toBeUndefined();
});
it("keeps the gate's return path on this website and off the gate itself", () => {
  expect(termsUpdateHref("/member/orders")).toBe(
    "/member/terms-update?returnTo=%2Fmember%2Forders",
  );
  expect(termsUpdateHref("https://evil.example/member")).toBe(
    "/member/terms-update?returnTo=%2Fmember",
  );
  expect(termsUpdateHref("/member/terms-update?from=gate")).toBe("/member/terms-update");
});

it("allows only exact shared pages after rejection, with terms still taking priority", async () => {
  vi.mocked(upstream).mockResolvedValue({ ...member, registrationStatus: "rejected" });
  for (const path of [
    "/member/profile",
    "/member/profile#notifications",
    "/member/delete-account",
    "/member/terms-update",
  ]) {
    expect((await requirePageSession(path, true)).profile.registrationStatus).toBe("rejected");
  }
  for (const path of [
    "/member",
    "/member/orders",
    "/member/bookings/new",
    "/member/saved-addresses",
    "/member/notifications",
    "/member/profile/other",
  ]) {
    await expect(requirePageSession(path, true)).rejects.toThrow(
      "redirect:/account-status/rejected",
    );
  }
});
