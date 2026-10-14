import { beforeEach, afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ values: {} as Record<string, string> }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => (state.values[key] ? { value: state.values[key] } : undefined),
  }),
}));
import { GET, POST, DELETE } from "@/app/api/push/route";
import { POST as validate } from "@/app/api/push/validate/route";
import { POST as auth } from "@/app/api/auth/[action]/route";
const profile = {
  id: "member-a",
  fullName: "Test Member",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01",
};
const fetchMock = vi.fn();
const ok = (data: unknown) => Response.json({ success: true, data });
function request(path: string, body: unknown = {}, origin = "https://web.example.invalid") {
  return new Request(`https://web.example.invalid${path}`, {
    method: "POST",
    headers: { origin, "x-renier-request": "1", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.stubEnv("WEB_ORIGIN", "https://web.example.invalid");
  vi.stubEnv("RENIER_API_BASE_URL", "https://api.example.invalid");
  vi.stubEnv("RENIER_API_PUSH_V1", "true");
  for (const key of ["API_KEY", "PROJECT_ID", "MESSAGING_SENDER_ID", "APP_ID", "VAPID_KEY"])
    vi.stubEnv(`NEXT_PUBLIC_FIREBASE_${key}`, `fixture-${key}`);
  state.values = { "__Host-renier-session": "session-a" };
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("default-off registration fails without calling the token endpoint", async () => {
  vi.stubEnv("RENIER_API_PUSH_V1", "false");
  fetchMock.mockImplementation(async () => ok(profile));
  expect(
    (await POST(request("/api/push", { token: "target", profileId: profile.id }))).status,
  ).toBe(503);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("registers only the authenticated owner and keeps the token in an HttpOnly binding", async () => {
  fetchMock
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(ok({ token: "target", privateField: "hidden" }));
  const result = await POST(request("/api/push", { token: "target", profileId: profile.id }));
  expect(await result.json()).toEqual({ registered: true });
  expect(result.headers.get("set-cookie")).toMatch(/HttpOnly/);
  expect(result.headers.get("set-cookie")).toMatch(/Secure/);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ token: "target", platform: "web" });
});
it("rejects wrong-account or extra-field input before binding", async () => {
  fetchMock.mockImplementation(async () => ok(profile));
  expect(
    (await POST(request("/api/push", { token: "target", profileId: "member-b" }))).status,
  ).toBe(409);
  expect(
    (
      await POST(
        request("/api/push", { token: "target", profileId: profile.id, platform: "android" }),
      )
    ).status,
  ).toBe(400);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it("rotation unregisters the old owned token before binding the new one", async () => {
  state.values["__Host-renier-push"] = JSON.stringify({ profileId: profile.id, token: "old" });
  fetchMock
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(ok({ unregistered: true }))
    .mockResolvedValueOnce(ok({ token: "new" }));
  expect((await POST(request("/api/push", { token: "new", profileId: profile.id }))).status).toBe(
    200,
  );
  expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ token: "old" });
});
it("another owner binding cannot be used to unregister a token", async () => {
  state.values["__Host-renier-push"] = JSON.stringify({ profileId: "member-b", token: "other" });
  fetchMock.mockImplementation(async () => ok(profile));
  expect((await DELETE(request("/api/push", { profileId: profile.id }))).status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("validates current owner and booking ownership and never accepts arbitrary URLs", async () => {
  state.values["__Host-renier-push"] = JSON.stringify({ profileId: profile.id, token: "target" });
  fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(ok({ id: "order-1" }));
  const result = await validate(
    request("/api/push/validate", {
      profileId: profile.id,
      eventId: "event-1",
      orderId: "order-1",
    }),
  );
  expect(await result.json()).toEqual({ destination: "/member/bookings/order-1" });
  expect(
    (
      await validate(
        request("/api/push/validate", {
          profileId: profile.id,
          eventId: "event-1",
          url: "https://evil.invalid",
        }),
      )
    ).status,
  ).toBe(400);
});
it("wrong-owner or denied-order messages cannot display or navigate", async () => {
  state.values["__Host-renier-push"] = JSON.stringify({ profileId: profile.id, token: "target" });
  fetchMock.mockResolvedValueOnce(ok(profile));
  expect(
    (await validate(request("/api/push/validate", { profileId: "member-b", eventId: "event-1" })))
      .status,
  ).toBe(403);
  fetchMock
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(Response.json({ success: false }, { status: 404 }));
  expect(
    (
      await validate(
        request("/api/push/validate", {
          profileId: profile.id,
          eventId: "event-1",
          orderId: "other",
        }),
      )
    ).status,
  ).toBe(404);
});
it("logout retains session on unregister failure and clears both cookies on successful retry", async () => {
  state.values["__Host-renier-push"] = JSON.stringify({ profileId: profile.id, token: "target" });
  fetchMock.mockResolvedValueOnce(ok(profile)).mockRejectedValueOnce(new Error("network"));
  const failed = await auth(request("/api/auth/logout"), {
    params: Promise.resolve({ action: "logout" }),
  });
  expect(failed.status).toBe(503);
  expect(failed.headers.has("set-cookie")).toBe(false);
  fetchMock.mockResolvedValueOnce(ok(profile)).mockResolvedValueOnce(ok({ unregistered: true }));
  const result = await auth(request("/api/auth/logout"), {
    params: Promise.resolve({ action: "logout" }),
  });
  expect(result.status).toBe(200);
  expect(result.headers.get("set-cookie")).toContain("__Host-renier-session=");
  expect(result.headers.get("set-cookie")).toContain("__Host-renier-push=");
});
it("enforces same-origin mutations and anonymous reads", async () => {
  expect((await POST(request("/api/push", {}, "https://evil.invalid"))).status).toBe(403);
  state.values = {};
  expect((await GET()).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("a stale tab cannot disable the newly signed-in account", async () => {
  fetchMock.mockImplementation(async () => ok(profile));
  const response = await DELETE(request("/api/push", { profileId: "member-b" }));
  expect(response.status).toBe(409);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(fetchMock).toHaveBeenCalledOnce();
});
