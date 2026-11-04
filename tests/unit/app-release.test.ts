import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { latestAppRelease } from "@/lib/server/app-release";

beforeEach(() => {
  vi.stubEnv("WEB_ORIGIN", "https://web.example.invalid");
  vi.stubEnv("RENIER_API_BASE_URL", "https://api.example.invalid");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("latest Android release", () => {
  it("reads the version and size from the API", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ tag: "mobile-v1.0.16", version: "1.0.16", sizeBytes: 65676043 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(latestAppRelease()).resolves.toEqual({ version: "1.0.16", sizeBytes: 65676043 });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.example.invalid/download/android/latest.json",
    );
  });

  it.each([
    ["the API refuses", () => new Response("", { status: 503 })],
    ["the shape is wrong", () => Response.json({ version: "<b>", sizeBytes: "big" })],
  ])("offers no build when %s", async (_name, response) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response()));
    await expect(latestAppRelease()).resolves.toBeUndefined();
  });

  it("offers no build when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(latestAppRelease()).resolves.toBeUndefined();
  });
});
