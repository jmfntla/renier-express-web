import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ token: "fixture" as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.token ? { value: state.token } : undefined) }),
}));
import { POST } from "@/app/api/profile-photo/route";
const profile = {
  id: "member",
  fullName: "Test",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01",
};
const fetchMock = vi.fn();
const ok = (data: unknown) => Response.json({ success: true, data });
function request(extra = false, valid = true, origin = "https://web.example.invalid") {
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(valid ? [255, 216, 255, 0] : [0, 0, 0])], "test.jpg", {
      type: "image/jpeg",
    }),
  );
  if (extra) form.set("bucket", "dcph-ids");
  return new Request("https://web.example.invalid/api/profile-photo", {
    method: "POST",
    headers: { origin, "x-renier-request": "1" },
    body: form,
  });
}
beforeEach(() => {
  state.token = "fixture";
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.WEB_ORIGIN = "https://web.example.invalid";
  process.env.RENIER_API_BASE_URL = "https://api.example.invalid";
});
it("uses a fixed bucket and only the returned upload path, then strips private fields", async () => {
  fetchMock
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(ok({ objectPath: "new-avatar.jpg" }))
    .mockResolvedValueOnce(
      ok({
        ...profile,
        avatarUrl: "https://media.example.invalid/new.jpg",
        avatarPath: "new-avatar.jpg",
      }),
    );
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("avatarPath");
  const uploaded = fetchMock.mock.calls[1][1].body as FormData;
  expect(uploaded.get("bucket")).toBe("avatars");
  expect(fetchMock.mock.calls[2][1].body).toBe(JSON.stringify({ avatarPath: "new-avatar.jpg" }));
  expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe("Bearer fixture");
});
it.each([
  [true, true],
  [false, false],
])("rejects injected fields or invalid JPEG before upload", async (extra, valid) => {
  fetchMock.mockResolvedValueOnce(ok(profile));
  expect((await POST(request(extra, valid))).status).toBe(400);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("denies anonymous upload without contacting storage", async () => {
  state.token = undefined;
  expect((await POST(request())).status).toBe(401);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("rejects cross-origin writes", async () => {
  expect((await POST(request(false, true, "https://attacker.invalid"))).status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("does not patch the profile or retry when storage fails", async () => {
  fetchMock.mockResolvedValueOnce(ok(profile)).mockRejectedValueOnce(new Error("offline"));
  expect((await POST(request())).status).toBe(503);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it("allows pending members to update their own avatar", async () => {
  const pending = { ...profile, registrationStatus: "pending" };
  fetchMock
    .mockResolvedValueOnce(ok(pending))
    .mockResolvedValueOnce(ok({ objectPath: "avatar.jpg" }))
    .mockResolvedValueOnce(ok(pending));
  expect((await POST(request())).status).toBe(200);
});
it("allows rejected members to update their own avatar", async () => {
  const rejected = { ...profile, registrationStatus: "rejected" };
  fetchMock
    .mockResolvedValueOnce(ok(rejected))
    .mockResolvedValueOnce(ok({ objectPath: "avatar.jpg" }))
    .mockResolvedValueOnce(ok(rejected));
  expect((await POST(request())).status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
it("reports profile save failure without retrying the completed upload", async () => {
  fetchMock
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(ok({ objectPath: "avatar.jpg" }))
    .mockRejectedValueOnce(new Error("save response lost"));
  expect((await POST(request())).status).toBe(503);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
