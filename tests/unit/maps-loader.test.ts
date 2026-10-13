// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "fixture-key");
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID", "");
});
afterEach(() => {
  document.head.replaceChildren();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  delete window.renierMapsReady;
  delete window.gm_authFailure;
});
it("requires a key but no map ID, shares concurrent loads and carries the CSP nonce", async () => {
  const { loadMaps, mapsConfigured } = await import("@/lib/maps/loader");
  const nonce = document.createElement("script");
  nonce.nonce = "test-nonce";
  document.head.append(nonce);
  expect(mapsConfigured()).toBe(true);
  const first = loadMaps(),
    second = loadMaps();
  expect(first).toBe(second);
  const script = document.querySelector<HTMLScriptElement>("script[src]")!;
  expect(script.nonce).toBe("test-nonce");
  window.renierMapsReady?.();
  await first;
  expect(document.querySelectorAll("script[src]")).toHaveLength(1);
});
it("missing configuration does not contact Google", async () => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "");
  const { loadMaps } = await import("@/lib/maps/loader");
  await expect(loadMaps()).rejects.toThrow("currently unavailable");
  expect(document.querySelector("script[src]")).toBeNull();
});
it("a network failure can retry, while provider authorization failure stays blocked", async () => {
  const { loadMaps } = await import("@/lib/maps/loader");
  const first = loadMaps();
  const failed = expect(first).rejects.toThrow("could not load");
  document.querySelector("script[src]")!.dispatchEvent(new Event("error"));
  await failed;
  const retry = loadMaps();
  window.renierMapsReady?.();
  await retry;
  window.gm_authFailure?.();
  await expect(loadMaps()).rejects.toThrow("could not be authorized");
});
it("a stalled provider request is bounded and clears its timer", async () => {
  vi.useFakeTimers();
  const { mapRequest } = await import("@/lib/maps/loader");
  const pending = mapRequest(new Promise(() => {}));
  const failed = expect(pending).rejects.toThrow("took too long");
  await vi.advanceTimersByTimeAsync(15000);
  await failed;
  expect(vi.getTimerCount()).toBe(0);
});
