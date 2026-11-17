import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.token ? { value: state.token } : undefined) }),
}));
import { GET as authGet, POST as authPost } from "@/app/api/auth/[action]/route";
import { GET as customer } from "@/app/api/customer/[...path]/route";
import { safeReturnTo, registerSchema } from "@/lib/api/contracts";
import { boundedBody } from "@/lib/server/http";

const profile = {
  id: "member-1",
  fullName: "Test Member",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01T00:00:00Z",
};
const fetchMock = vi.fn();
const ok = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200 });
const authContext = (action: string) => ({ params: Promise.resolve({ action }) });
function request(
  path: string,
  method = "GET",
  body?: unknown,
  origin = "https://web.example.invalid",
) {
  return new Request("https://web.example.invalid" + path, {
    method,
    headers: {
      origin,
      "x-renier-request": "1",
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}
const customerRequest = (path: string, method = "GET", body?: unknown) =>
  customer(request("/api/customer/" + path, method, body), {
    params: Promise.resolve({ path: path.split("?")[0].split("/") }),
  });

describe("order action adapter", () => {
  it("allows only booking-scoped tracking and removes rider identifiers", async () => {
    state.token = "test-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      ok({
        available: true,
        status: "out_for_delivery",
        rider: {
          id: "private-rider",
          firstName: "Test",
          fullName: "Test Rider",
          contactNumber: "09123456789",
          vehiclePlate: "TEST",
          ratingAverage: null,
          ratingCount: 0,
        },
        location: {
          latitude: 0,
          longitude: 0,
          recordedAt: "2026-09-07",
          riderId: "private-rider",
          speed: 10,
        },
      }),
    );
    const response = await customerRequest("bookings/order-1/tracking");
    expect(response.status).toBe(200);
    expect(await response.text()).not.toMatch(/private-rider|speed/);
    expect((await customerRequest("gps/rider/other/latest")).status).toBe(404);
    expect((await customerRequest("riders/other/rating-summary")).status).toBe(404);
  });
  it("keeps public proof fields while dropping private storage paths and unsafe URLs", async () => {
    state.token = "test-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      ok({
        id: "order-1",
        referenceCode: "REF",
        currentStatus: "delivered",
        recipientName: "Test",
        recipientContact: "09123456789",
        pickupAddress: "Pickup",
        dropoffAddress: "Delivery",
        preferredPickupDate: "2026-09-07",
        preferredDeliveryDate: "2026-09-07",
        createdAt: "2026-09-07",
        itemDescription: "Parcel",
        history: [],
        pod: {
          id: "proof",
          capturedAt: "2026-09-07",
          photoUrl: "https://media.example.invalid/proof?signature=abc",
          signatureUrl: "javascript:alert(1)",
          photoPath: "private-path",
          riderId: "private-rider",
          latitude: 0,
          longitude: 0,
        },
      }),
    );
    const response = await customerRequest("bookings/order-1");
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.pod.photoUrl).toContain("https://media.example.invalid");
    expect(result.pod.latitude).toBe(0);
    expect(JSON.stringify(result)).not.toMatch(/private-path|private-rider|javascript:/);
  });
  it.each([
    [
      "bookings/order-1/cancel",
      "PATCH",
      {},
      { id: "order-1", currentStatus: "cancelled", cancelledBy: "private-member" },
    ],
    [
      "bookings/order-1/rating",
      "POST",
      { stars: 5, comment: "Good" },
      {
        id: "rating-1",
        orderId: "order-1",
        stars: 5,
        comment: "Good",
        createdAt: "2026-09-07",
        riderId: "private-rider",
        byProfileId: "private-member",
      },
    ],
  ])("forwards owned %s action with stripped output", async (path, method, body, result) => {
    state.token = "test-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(ok(result));
    const response = await customerRequest(path as string, method as string, body);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toMatch(/private-member|private-rider/);
    expect(fetchMock.mock.calls[1][0]).toBe("https://api.example.invalid/" + path);
  });
  it.each([
    ["cancel", { senderId: "other" }],
    ["rating", { stars: 0 }],
    ["rating", { stars: 5.5 }],
    ["rating", { stars: 5, comment: "x".repeat(501) }],
    ["rating", { stars: 5, riderId: "other" }],
    ["reschedule", { newDate: "2026-02-30" }],
    ["reschedule", { newDate: "2026-10-10", senderId: "other" }],
  ])("rejects invalid %s payload", async (action, body) => {
    state.token = "test-token";
    fetchMock.mockResolvedValueOnce(ok(profile));
    expect(
      (
        await customerRequest(
          "bookings/order-1/" + action,
          action === "rating" ? "POST" : "PATCH",
          body,
        )
      ).status,
    ).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it.each(["cancel", "reschedule", "rating"])("denies pending %s mutations", async (action) => {
    state.token = "pending";
    fetchMock.mockResolvedValueOnce(ok({ ...profile, registrationStatus: "pending" }));
    expect(
      (
        await customerRequest(
          "bookings/order-1/" + action,
          action === "rating" ? "POST" : "PATCH",
          {},
        )
      ).status,
    ).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
beforeEach(() => {
  state.token = undefined;
  delete process.env.RENIER_API_INTRADAY_V1;
  process.env.RENIER_API_BASE_URL = "https://api.example.invalid";
  process.env.WEB_ORIGIN = "https://web.example.invalid";
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
describe("session boundary", () => {
  it("sets an HttpOnly secure cookie and strips credentials/private profile data", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        accessToken: "fixture-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        profile: { ...profile, passwordHash: "secret-hash", dcphIdPhotoPath: "private-id" },
      }),
    );
    const response = await authPost(
      request("/api/auth/login", "POST", { email: profile.email, password: "123456" }),
      authContext("login"),
    );
    expect(response.status).toBe(200);
    const cookie = response.headers.get("set-cookie")!;
    expect(cookie).toContain("__Host-renier-session=fixture-token");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=lax");
    expect(await response.text()).not.toMatch(/fixture-token|secret-hash|private-id|accessToken/);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it.each(["admin", "rider"])("does not create a %s browser session", async (role) => {
    fetchMock.mockResolvedValueOnce(
      ok({ accessToken: "fixture-token", expiresAt: 2000000000, profile: { ...profile, role } }),
    );
    const response = await authPost(
      request("/api/auth/login", "POST", { email: profile.email, password: "123456" }),
      authContext("login"),
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
  it("requires a session before reading customer data", async () => {
    expect((await customerRequest("bookings")).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects pending order reads after checking the current profile", async () => {
    state.token = "pending-token";
    fetchMock.mockResolvedValueOnce(ok({ ...profile, registrationStatus: "pending" }));
    expect((await customerRequest("bookings")).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("allows pending members to update their profile", async () => {
    state.token = "pending-token";
    const pending = { ...profile, registrationStatus: "pending" };
    fetchMock
      .mockResolvedValueOnce(ok(pending))
      .mockResolvedValueOnce(ok({ ...pending, fullName: "Updated Name" }));
    const response = await customerRequest("me/profile", "PATCH", {
      fullName: "Updated Name",
      contactNumber: profile.contactNumber,
    });
    expect(response.status).toBe(200);
    expect((await response.json()).fullName).toBe("Updated Name");
  });
  it("rejects expired sessions without clearing a potentially newer cookie", async () => {
    state.token = "old-token";
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: { message: "expired" } }), {
        status: 401,
      }),
    );
    const response = await authGet(request("/api/auth/session"), authContext("session"));
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("SESSION_EXPIRED");
    expect(response.headers.get("set-cookie")).toBeNull();
  });
  it("rotates password cookies without exposing the new token", async () => {
    state.token = "old-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(
        ok({ message: "Password updated", accessToken: "new-token", expiresAt: 2000000000 }),
      );
    const response = await customerRequest("me/change-password", "POST", {
      currentPassword: "old-password",
      newPassword: "New-password1",
    });
    expect(response.headers.get("set-cookie")).toContain("new-token");
    expect(await response.text()).not.toContain("new-token");
  });
  it("wrong current password does not clear the active session", async () => {
    state.token = "valid-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, error: { message: "Current password is incorrect" } }),
          { status: 401 },
        ),
      );
    const response = await customerRequest("me/change-password", "POST", {
      currentPassword: "incorrect",
      newPassword: "New-password1",
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect((await response.json()).code).toBe("UPSTREAM");
  });
  it("logout clears only this browser cookie and performs no upstream mutation", async () => {
    const response = await authPost(request("/api/auth/logout", "POST"), authContext("logout"));
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
describe("password reset by emailed code", () => {
  it("forwards the backend's acknowledgement without signing anyone in", async () => {
    const message =
      "If an account exists for that email, we have sent it a 6-digit reset code. It expires in 10 minutes.";
    fetchMock.mockResolvedValueOnce(ok({ message }));
    const response = await authPost(
      request("/api/auth/forgot-password", "POST", { email: "Member@Example.invalid" }),
      authContext("forgot-password"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: "member@example.invalid",
    });
  });

  it("sends the code and new password and never sets a session cookie", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({ message: "Password updated. Sign in with your new password." }),
    );
    const response = await authPost(
      request("/api/auth/reset-password", "POST", {
        email: profile.email,
        code: "123 456",
        newPassword: "New-password1",
      }),
      authContext("reset-password"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/auth\/reset-password$/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: profile.email,
      code: "123456",
      newPassword: "New-password1",
    });
  });

  it("shows the backend's refusal for a suspended account's reset (renier-express 3effa90)", async () => {
    // A suspended account is answered as an unknown email: the generic
    // wrong-code 400, before any code is checked.
    const message = "That code is incorrect or has expired. Request a new one.";
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: { message } }), { status: 400 }),
    );
    const response = await authPost(
      request("/api/auth/reset-password", "POST", {
        email: profile.email,
        code: "123456",
        newPassword: "New-password1",
      }),
      authContext("reset-password"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ message });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each([
    { email: profile.email, code: "12345", newPassword: "New-password1" },
    { email: profile.email, code: "123456", newPassword: "weakpass" },
    { email: profile.email, code: "123456", newPassword: "New-password1", role: "admin" },
  ])("rejects an invalid reset before calling the backend", async (body) => {
    const response = await authPost(
      request("/api/auth/reset-password", "POST", body),
      authContext("reset-password"),
    );
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes the backend's wrong-code message through", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: { message: "That code is incorrect or has expired. Request a new one." },
        }),
        { status: 400 },
      ),
    );
    const response = await authPost(
      request("/api/auth/reset-password", "POST", {
        email: profile.email,
        code: "123456",
        newPassword: "New-password1",
      }),
      authContext("reset-password"),
    );
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      "That code is incorrect or has expired. Request a new one.",
    );
  });
});

describe("adapter validation", () => {
  it("keeps registration upload tickets server-side", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ ticket: "private-upload-ticket", expiresAt: Date.now() + 60000 }))
      .mockResolvedValueOnce(ok({ objectPath: "dcph-ids/new-id.jpg", signedUrl: "private-url" }));
    const form = new FormData();
    form.set(
      "file",
      new File([new Uint8Array([255, 216, 255, 217])], "id.jpg", { type: "image/jpeg" }),
    );
    const response = await authPost(
      new Request("https://web.example.invalid/api/auth/registration-photo", {
        method: "POST",
        headers: { origin: "https://web.example.invalid", "x-renier-request": "1" },
        body: form,
      }),
      authContext("registration-photo"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ objectPath: "dcph-ids/new-id.jpg" });
    expect(fetchMock.mock.calls[1][1].headers["x-registration-upload-ticket"]).toBe(
      "private-upload-ticket",
    );
  });
  it("rejects a file with a false JPEG content type before acquiring a ticket", async () => {
    const form = new FormData();
    form.set("file", new File(["not-an-image"], "id.jpg", { type: "image/jpeg" }));
    const response = await authPost(
      new Request("https://web.example.invalid/api/auth/registration-photo", {
        method: "POST",
        headers: { origin: "https://web.example.invalid", "x-renier-request": "1" },
        body: form,
      }),
      authContext("registration-photo"),
    );
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([
    ["AbCdE1234", "Invite codes have 10 characters. You entered 9."],
    [
      "ZZZZZZZZZZ",
      "Invite codes use only letters and numbers, with at least one uppercase letter, one lowercase letter and one number.",
    ],
  ])("rejects invite %s with the same 400 message on both auth routes", async (code, message) => {
    const responses = [
      await authGet(request(`/api/auth/invite?code=${code}`), authContext("invite")),
      await authPost(
        request("/api/auth/register", "POST", {
          fullName: "Test Member",
          email: profile.email,
          contactNumber: profile.contactNumber,
          password: "Testing123!",
          inviteCode: code,
        }),
        authContext("register"),
      ),
    ];
    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ message });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("preserves invite code case and returns only the validation result", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        valid: true,
        reason: "valid",
        message: "Invite code is valid",
        createdBy: "admin-private-id",
      }),
    );
    const response = await authGet(
      request("/api/auth/invite?code=Abcdef1234"),
      authContext("invite"),
    );
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.invalid/invite-codes/Abcdef1234");
    expect(await response.text()).not.toContain("admin-private-id");
  });
  it("preserves rate-limit information without retrying recovery", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: { message: "Please try again later", developerMessage: "private" },
        }),
        { status: 429, headers: { "retry-after": "60" } },
      ),
    );
    const response = await authPost(
      request("/api/auth/forgot-password", "POST", { email: profile.email }),
      authContext("forgot-password"),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(await response.text()).not.toContain("private");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects cross-origin writes before any upstream request", async () => {
    const response = await authPost(
      request("/api/auth/login", "POST", {}, "https://attacker.invalid"),
      authContext("login"),
    );
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each(["admin/bookings", "../me", "https:/attacker", "bookings/id/cancel"])(
    "does not proxy unimplemented or privileged path %s",
    async (path) => {
      expect((await customerRequest(path)).status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
  it.each([
    "bookings?limit=201",
    "bookings?offset=-1",
    "bookings?limit=2&limit=3",
    "bookings?senderId=other",
  ])("rejects invalid or unapproved query %s", async (path) => {
    expect((await customerRequest(path)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses only the fixed origin and authenticated bearer header", async () => {
    state.token = "valid-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(ok({ items: [], total: 0, limit: 20, offset: 0, hasMore: false }));
    expect((await customerRequest("bookings?limit=20")).status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe("https://api.example.invalid/bookings?limit=20");
    expect(fetchMock.mock.calls[1][1].headers).toEqual({
      Accept: "application/json",
      Authorization: "Bearer valid-token",
    });
  });
  it("fails closed on malformed contracts", async () => {
    state.token = "valid-token";
    fetchMock.mockResolvedValueOnce(ok({ id: "member-1" }));
    expect((await customerRequest("bookings")).status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("forwards the accepted terms version with a registration", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        accessToken: "fixture-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        profile: { ...profile, registrationStatus: "pending" },
      }),
    );
    const response = await authPost(
      request("/api/auth/register", "POST", {
        fullName: "Test Member",
        email: profile.email,
        contactNumber: profile.contactNumber,
        password: "Testing123!",
        inviteCode: "Abcdef1234",
        acceptedTermsVersion: "2026-11-11",
      }),
      authContext("register"),
    );
    expect(response.status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      acceptedTermsVersion: "2026-11-11",
    });
  });
  it("never automatically retries a failed registration", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network"));
    const response = await authPost(
      request("/api/auth/register", "POST", {
        fullName: "Test Member",
        email: profile.email,
        contactNumber: profile.contactNumber,
        password: "Testing123!",
        inviteCode: "Abcdef1234",
      }),
      authContext("register"),
    );
    expect(response.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("enforces body bounds even without content-length", async () => {
    await expect(
      boundedBody(
        new Request("https://web.example.invalid", { method: "POST", body: "123456" }),
        5,
      ),
    ).rejects.toMatchObject({ status: 413 });
  });
  it("normalizes PH numbers and rejects injected account roles", () => {
    const values = {
      fullName: "Test Member",
      email: " MEMBER@example.invalid ",
      contactNumber: "+63 912-345-6789",
      password: "Testing123!",
      inviteCode: "Abcdef1234",
    };
    expect(registerSchema.parse(values).contactNumber).toBe("09123456789");
    expect(registerSchema.safeParse({ ...values, role: "admin" }).success).toBe(false);
  });
  it.each([
    "https://evil.invalid",
    "//evil.invalid",
    "/member/../../api/auth/logout",
    "/member/%2f%2fevil.invalid",
    "/member/\\evil.invalid",
  ])("rejects unsafe return destination %s", (value) =>
    expect(safeReturnTo(value)).toBe("/member"),
  );
  it("preserves a member detail destination", () =>
    expect(safeReturnTo("/member/bookings/order-1?from=inbox")).toBe(
      "/member/bookings/order-1?from=inbox",
    ));
});

describe("email codes", () => {
  it("forwards a confirmation code for a pending member", async () => {
    state.token = "fixture-token";
    fetchMock
      .mockResolvedValueOnce(ok({ ...profile, registrationStatus: "pending" }))
      .mockResolvedValueOnce(
        ok({ message: "Email confirmed.", emailVerifiedAt: "2026-10-13T00:00:00Z" }),
      );
    const response = await customer(
      request("/api/customer/me/verify-email", "POST", { code: "123 456" }),
      { params: Promise.resolve({ path: ["me", "verify-email"] }) },
    );
    expect(response.status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ code: "123456" });
  });

  it("explains a code that could not be sent instead of a generic outage", async () => {
    state.token = "fixture-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, error: { message: "Internal server error" } }),
          { status: 503 },
        ),
      );
    const response = await customer(request("/api/customer/me/resend-verification", "POST"), {
      params: Promise.resolve({ path: ["me", "resend-verification"] }),
    });
    expect(response.status).toBe(503);
    expect((await response.json()).message).toBe(
      "We could not send the code right now. Try again in a few minutes.",
    );
  });

  it("replaces the backend's rate-limit text with a member message", async () => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: { message: "ThrottlerException: Too Many Requests" },
        }),
        { status: 429, headers: { "retry-after": "60" } },
      ),
    );
    const response = await customer(request("/api/customer/me/resend-verification", "POST"), {
      params: Promise.resolve({ path: ["me", "resend-verification"] }),
    });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect((await response.json()).message).toBe("Too many attempts. Wait a minute and try again.");
  });
});

describe("only renier-express list endpoints", () => {
  it("does not offer the removed unread-count endpoint", async () => {
    state.token = "fixture-token";
    expect((await customerRequest("notifications/unread-count")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([
    "bookings?view=active",
    "bookings?limit=201",
    "bookings?limit=1&limit=2",
    "notifications?view=all",
    "notifications?search=x",
  ])("rejects the unsupported query %s before calling the backend", async (path) => {
    state.token = "fixture-token";
    expect((await customerRequest(path)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("forwards the most-recent-orders page the website groups by status", async () => {
    state.token = "fixture-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(ok({ items: [], total: 0, limit: 200, offset: 0, hasMore: false }));
    expect((await customerRequest("bookings?limit=200&offset=0&search=pickup")).status).toBe(200);
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://api.example.invalid/bookings?limit=200&offset=0&search=pickup",
    );
  });
});

describe("P05/P06 shipping adapter", () => {
  const location = { formattedAddress: "Test address", latitude: 14.55, longitude: 121.02 };
  const address = {
    ...location,
    id: "address-1",
    label: "Home",
    isDefault: true,
    notes: "Keep notes",
    placeId: "place-1",
    createdAt: "2026-09-01",
  };
  const input = {
    ...location,
    label: "Home",
    addressType: "sender",
    personName: "Test Member",
    contactNumber: "09123456789",
    isDefault: false,
    notes: "Keep notes",
    placeId: "place-1",
  };
  const booking = {
    pickupAddress: "Pickup",
    pickupLat: 14.55,
    pickupLng: 121.02,
    dropoffAddress: "Recipient",
    dropoffLat: 14.55,
    dropoffLng: 121.02,
    recipientName: "Test Recipient",
    recipientContact: "09123456789",
    preferredPickupDate: "2026-10-01",
    preferredDeliveryDate: "2026-10-02",
    itemDescription: "Parcel",
    itemLengthCm: 30,
    itemWidthCm: 20,
    itemHeightCm: 15,
    itemWeightKg: 1.5,
    paymentOnDelivery: false,
    codAmount: 0,
  };
  it("reads and normalizes legacy addresses without disclosing owner fields", async () => {
    state.token = "fixture-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(ok([{ ...address, addressType: null, profileId: "private" }]));
    const response = await customerRequest("addresses");
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data[0].addressType).toBe("sender");
    expect(data[0]).not.toHaveProperty("profileId");
  });
  it("forwards complete edit metadata and uses the authenticated bearer only", async () => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(ok(address));
    expect((await customerRequest("addresses/address-1", "PATCH", input)).status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(input);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fixture-token");
  });
  it("preserves an owned-address 404 rather than pretending it was deleted", async () => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: { message: "Address not found" } }), {
        status: 404,
      }),
    );
    expect((await customerRequest("addresses/other", "DELETE")).status).toBe(404);
  });
  it.each(["addresses", "settings", "ai/capacity/2026-10-01"])(
    "denies pending access to %s",
    async (path) => {
      state.token = "fixture-token";
      fetchMock.mockResolvedValueOnce(ok({ ...profile, registrationStatus: "pending" }));
      expect((await customerRequest(path)).status).toBe(403);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
  it("does not send an invalid capacity date upstream", async () => {
    expect((await customerRequest("ai/capacity/2026-02-30")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sanitizes live settings to the customer subset", async () => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      ok({
        deliveryFeePhp: 125,
        cutoffTime: "20:00",
        isPastCutoff: false,
        earliestBookablePickupDate: "2026-10-01",
        coverageAreas: [{ name: "Area", latitude: 14.55, longitude: 121.02, radiusKm: 10 }],
        riderCommissionPhp: 50,
      }),
    );
    const response = await customerRequest("settings");
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("riderCommissionPhp");
  });
  it("creates a scheduled booking once without a B01 gate or client fee", async () => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      ok({
        id: "order-1",
        referenceCode: "REF-1",
        currentStatus: "confirmed",
        deliveryFeeAmount: 125,
        codAmount: 0,
        totalCollectionAmount: 125,
        senderId: "private",
      }),
    );
    const response = await customerRequest("bookings", "POST", booking);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("private");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(booking);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("does not retry an ambiguous booking result", async () => {
    state.token = "fixture-token";
    fetchMock
      .mockResolvedValueOnce(ok(profile))
      .mockRejectedValueOnce(new Error("connection lost"));
    expect((await customerRequest("bookings", "POST", booking)).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("rejects booking overrides and incomplete address edits before a write", async () => {
    state.token = "fixture-token";
    fetchMock.mockImplementation(async () => ok(profile));
    expect(
      (await customerRequest("bookings", "POST", { ...booking, deliveryFeeAmount: 0 })).status,
    ).toBe(400);
    expect((await customerRequest("addresses/address-1", "PATCH", { label: "New" })).status).toBe(
      400,
    );
    expect(fetchMock.mock.calls.every((call) => call[0].endsWith("/me"))).toBe(true);
  });
});

describe("notification preference channels", () => {
  const preferences = {
    booking: { inApp: true, push: true },
    delivery: { inApp: true, push: true },
    account: { inApp: true, push: true },
    marketing: { inApp: true, push: false },
  };
  it.each([false, true])(
    "reads the backend envelope with and without the email channel: %s",
    async (email) => {
      state.token = "fixture-token";
      const response = Object.fromEntries(
        Object.entries(preferences).map(([category, channels]) => [
          category,
          email ? { ...channels, email: false } : channels,
        ]),
      );
      fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(ok(response));
      const result = await customerRequest("me/notification-preferences");
      expect(result.status).toBe(200);
      // The email channel (renier-express d06bdd5) is kept when the backend sends it.
      expect(await result.json()).toEqual(response);
      expect(fetchMock.mock.calls[1][0]).toBe(
        "https://api.example.invalid/me/notification-preferences",
      );
    },
  );
  it("forwards a single channel patch without overwriting the other channel", async () => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(ok(preferences));
    expect(
      (
        await customerRequest("me/notification-preferences", "PATCH", {
          marketing: { push: false },
        })
      ).status,
    ).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ marketing: { push: false } });
  });
  it.each([
    {},
    { booking: {} },
    { booking: { inApp: "false" } },
    { booking: { push: true, profileId: "other" } },
  ])("rejects empty/unknown/nonboolean preference fields %j", async (body) => {
    state.token = "fixture-token";
    fetchMock.mockResolvedValueOnce(ok(profile));
    expect((await customerRequest("me/notification-preferences", "PATCH", body)).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("same-day adapter", () => {
  const body = {
    pickupAddress: "Pickup",
    pickupLatitude: 14.55,
    pickupLongitude: 121.02,
    dropoffAddress: "Delivery",
    dropoffLatitude: 14.56,
    dropoffLongitude: 121.03,
    recipientName: "Recipient",
    recipientContact: "09123456789",
    preferredDeliveryDate: "2030-10-02",
    itemDescription: "Parcel",
    itemLengthCm: 30,
    itemWidthCm: 20,
    itemHeightCm: 15,
    itemWeightKg: 1.5,
    paymentOnDelivery: false,
    codAmount: 0,
  };
  it("blocks creation before B02 deployment without forwarding the write", async () => {
    state.token = "test-token";
    fetchMock.mockResolvedValue(ok(profile));
    expect((await customerRequest("bookings/intraday", "POST", body)).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("allows the exact DTO and removes rider assignment and private order fields", async () => {
    process.env.RENIER_API_INTRADAY_V1 = "true";
    state.token = "test-token";
    fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(
      ok({
        order: {
          id: "order-1",
          referenceCode: "REF",
          currentStatus: "order_placed",
          deliveryFeeAmount: 175.5,
          totalCollectionAmount: 175.5,
          intradayExpiresAt: "2030-10-01T08:10:00Z",
          intradayRiderId: "private-rider",
          senderId: "private-sender",
        },
        assignedRider: { riderId: "private-rider", distanceKm: 1 },
      }),
    );
    const response = await customerRequest("bookings/intraday", "POST", body);
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.order.codAmount).toBe(0);
    expect(JSON.stringify(result)).not.toMatch(/private-|assignedRider|senderId|intradayRiderId/);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(body);
  });
  it("rejects client-selected pickup fields and pending members", async () => {
    process.env.RENIER_API_INTRADAY_V1 = "true";
    state.token = "test-token";
    fetchMock.mockResolvedValue(ok(profile));
    expect(
      (
        await customerRequest("bookings/intraday", "POST", {
          ...body,
          preferredPickupDate: "2030-10-01",
        })
      ).status,
    ).toBe(400);
    fetchMock.mockResolvedValue(ok({ ...profile, registrationStatus: "pending" }));
    expect((await customerRequest("bookings/intraday", "POST", body)).status).toBe(403);
  });
});
describe("rejected write logging", () => {
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    warn.mockRestore();
  });
  const login = (headers: Record<string, string>, body: unknown = {}) =>
    authPost(
      new Request("https://web.example.invalid/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
      authContext("login"),
    );
  const logged = () => warn.mock.calls.map((call) => call.join(" ")).join("\n");

  it("logs an origin mismatch with both origins and keeps the member response", async () => {
    const response = await login({
      origin: "https://attacker.invalid",
      "x-renier-request": "1",
      "sec-fetch-site": "same-origin",
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      message: "Reload this page and try again.",
      code: "ORIGIN",
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(logged()).toContain("reason=origin-mismatch");
    expect(logged()).toContain('origin="https://attacker.invalid"');
    expect(logged()).toContain('expected="https://web.example.invalid"');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("logs a missing Origin header as an origin mismatch", async () => {
    const response = await login({ "x-renier-request": "1" });
    expect(response.status).toBe(403);
    expect(logged()).toContain("reason=origin-mismatch");
    expect(logged()).toContain('origin="(none)"');
  });
  it("logs a missing request header separately from an origin mismatch", async () => {
    const response = await login({ origin: "https://web.example.invalid" });
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("ORIGIN");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(logged()).toContain("reason=missing-request-header");
    expect(logged()).not.toContain("origin-mismatch");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("logs a cross-site fetch with its own reason", async () => {
    const response = await login({
      origin: "https://web.example.invalid",
      "x-renier-request": "1",
      "sec-fetch-site": "cross-site",
    });
    expect(response.status).toBe(403);
    expect((await response.json()).message).toBe("This request is not allowed.");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(logged()).toContain("reason=cross-site-fetch");
    expect(logged()).toContain('site="cross-site"');
  });
  it("never logs cookies, request bodies or the backend address", async () => {
    await login(
      { origin: "https://attacker.invalid", cookie: "__Host-renier-session=cookie-secret" },
      { email: profile.email, password: "password-secret" },
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(logged()).not.toMatch(/cookie-secret|password-secret|api\.example\.invalid/);
    expect(logged()).not.toContain(profile.email);
  });
  it("does not log accepted writes", async () => {
    fetchMock.mockResolvedValueOnce(
      ok({
        accessToken: "fixture-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        profile,
      }),
    );
    const response = await authPost(
      request("/api/auth/login", "POST", { email: profile.email, password: "123456" }),
      authContext("login"),
    );
    expect(response.status).toBe(200);
    expect(warn).not.toHaveBeenCalled();
  });
});

it("lets rejected members accept terms, preserving the backend response", async () => {
  state.token = "test-token";
  fetchMock
    .mockResolvedValueOnce(
      ok({ ...profile, registrationStatus: "rejected", termsAcceptanceRequired: true }),
    )
    .mockResolvedValueOnce(
      ok({ ...profile, registrationStatus: "rejected", termsAcceptanceRequired: false }),
    );
  const response = await customerRequest("me/accept-terms", "POST", { version: "2026-11-11" });
  expect(response.status).toBe(200);
  expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ version: "2026-11-11" }));
  expect(await response.json()).toMatchObject({
    registrationStatus: "rejected",
    termsAcceptanceRequired: false,
  });
});

it.each(["bookings", "addresses", "settings", "ai/capacity/2026-11-16", "notifications"])(
  "denies rejected access to %s without forwarding",
  async (path) => {
    state.token = "test-token";
    fetchMock.mockResolvedValueOnce(ok({ ...profile, registrationStatus: "rejected" }));
    expect((await customerRequest(path)).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

it("lets rejected members read their account preferences", async () => {
  state.token = "test-token";
  const channels = { inApp: true, push: false };
  fetchMock
    .mockResolvedValueOnce(ok({ ...profile, registrationStatus: "rejected" }))
    .mockResolvedValueOnce(
      ok({ booking: channels, delivery: channels, account: channels, marketing: channels }),
    );
  expect((await customerRequest("me/notification-preferences")).status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
