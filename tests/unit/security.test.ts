import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { GET } from "@/app/api/health/route";

beforeEach(() => {
  vi.stubEnv("WEB_ORIGIN", "https://web.example.invalid");
  vi.stubEnv("RENIER_API_BASE_URL", "https://api.example.invalid");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("security response policy", () => {
  it("replaces spoofed policy/nonce and generates fresh nonces with HTTPS protections", () => {
    vi.stubEnv("NODE_ENV", "production");
    const request = new NextRequest("https://web.example.invalid/member", {
      headers: { "x-nonce": "attacker", "Content-Security-Policy": "script-src *" },
    });
    const first = proxy(request);
    const second = proxy(request);
    expect(first.headers.get("content-security-policy")).not.toEqual(
      second.headers.get("content-security-policy"),
    );
    expect(first.headers.get("content-security-policy")).not.toMatch(/attacker|unsafe-eval/);
    expect(first.headers.get("content-security-policy")).toContain("upgrade-insecure-requests");
    expect(first.headers.get("x-middleware-request-content-security-policy")).toEqual(
      first.headers.get("content-security-policy"),
    );
    expect(first.headers.get("x-middleware-request-x-nonce")).not.toBe("attacker");
    expect(first.headers.get("strict-transport-security")).toBe("max-age=31536000");
    expect(first.headers.get("cache-control")).toBe("private, no-store");
  });
  it("passes the requested page to the member layout, replacing any caller value", () => {
    const request = new NextRequest("https://web.example.invalid/member/orders?view=active", {
      headers: { "x-renier-path": "https://evil.example.invalid/" },
    });
    expect(proxy(request).headers.get("x-middleware-request-x-renier-path")).toBe(
      "/member/orders?view=active",
    );
  });
  it("does not upgrade local HTTP based on spoofed proxy metadata", () => {
    vi.stubEnv("WEB_ORIGIN", "http://localhost:3001");
    const result = proxy(
      new NextRequest("http://localhost:3001/login", { headers: { "x-forwarded-proto": "https" } }),
    );
    expect(result.headers.has("strict-transport-security")).toBe(false);
    expect(result.headers.get("content-security-policy")).not.toContain(
      "upgrade-insecure-requests",
    );
  });
});

describe("app download link", () => {
  const rewriteTarget = "x-middleware-rewrite";

  it.each([
    ["/download", "https://api.example.invalid/download"],
    ["/download/android", "https://api.example.invalid/download/android"],
    ["/download/android/latest.json", "https://api.example.invalid/download/android/latest.json"],
    ["/download/img/app-icon.png?v=2", "https://api.example.invalid/download/img/app-icon.png?v=2"],
  ])("serves %s from the API", (path, target) => {
    const result = proxy(new NextRequest(`https://web.example.invalid${path}`));
    expect(result.headers.get(rewriteTarget)).toBe(target);
  });

  it("does not send the member's session cookie to the API", () => {
    const request = new NextRequest("https://web.example.invalid/download", {
      headers: { cookie: "session=private", "user-agent": "phone" },
    });
    const result = proxy(request);
    const forwarded = result.headers.get("x-middleware-override-headers")?.split(",");
    expect(forwarded).toContain("user-agent");
    expect(forwarded).not.toContain("cookie");
  });

  it.each(["/downloads", "/download-app", "/member/download", "/%2e%2e/download/../login"])(
    "leaves %s to the website",
    (path) => {
      const result = proxy(new NextRequest(`https://web.example.invalid${path}`));
      expect(result.headers.has(rewriteTarget)).toBe(false);
    },
  );

  it("falls through to the website when the API origin is not configured", () => {
    vi.stubEnv("RENIER_API_BASE_URL", "");
    const result = proxy(new NextRequest("https://web.example.invalid/download"));
    expect(result.headers.has(rewriteTarget)).toBe(false);
  });
});

describe("read-only health", () => {
  it("checks the fixed dependency without credentials and strips infrastructure details", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        success: true,
        data: { status: "ok", persistence: "postgres", secret: "private" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await GET();
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ status: "ok", api: "reachable" });
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.invalid/health",
      expect.objectContaining({
        method: "GET",
        headers: { Accept: "application/json" },
        redirect: "error",
        cache: "no-store",
        signal: expect.any(AbortSignal),
      }),
    );
  });
  for (const failure of ["network", "http", "invalid", "oversize", "bad-status"] as const)
    it(`returns sanitized unavailable for ${failure}`, async () => {
      const fetchMock = vi.fn();
      if (failure === "network")
        fetchMock.mockRejectedValue(new Error("private database hostname"));
      else if (failure === "http")
        fetchMock.mockResolvedValue(new Response("private", { status: 503 }));
      else if (failure === "invalid") fetchMock.mockResolvedValue(new Response("private HTML"));
      else if (failure === "oversize") fetchMock.mockResolvedValue(new Response("x".repeat(17000)));
      else fetchMock.mockResolvedValue(Response.json({ success: true, data: { status: "down" } }));
      vi.stubGlobal("fetch", fetchMock);
      const result = await GET();
      expect(result.status).toBe(503);
      expect(await result.json()).toEqual({ status: "unavailable" });
    });
  it("does not probe when server configuration is invalid", async () => {
    vi.stubEnv("RENIER_API_BASE_URL", "http://private.invalid");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await GET()).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
