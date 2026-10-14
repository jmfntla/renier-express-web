import { afterEach, expect, it, vi } from "vitest";
import { sessionLock, sessionOperationPending } from "@/lib/session/browser";
afterEach(() => vi.unstubAllGlobals());
it("tracks queued session operations under the exclusive browser lock", async () => {
  let release!: (value: string) => void;
  const request = vi.fn((_name, _options, action) => action());
  vi.stubGlobal("navigator", { locks: { request } });
  const action = vi.fn(
    () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
  );
  const pending = sessionLock(action);
  expect(sessionOperationPending()).toBe(true);
  expect(request).toHaveBeenCalledWith("renier-browser-session", { mode: "exclusive" }, action);
  release("saved");
  expect(await pending).toBe("saved");
  expect(sessionOperationPending()).toBe(false);
});
it("clears the pending state after failures and works without Web Locks", async () => {
  vi.stubGlobal("navigator", {});
  await expect(
    sessionLock(async () => {
      throw new Error("failed");
    }),
  ).rejects.toThrow("failed");
  expect(sessionOperationPending()).toBe(false);
  expect(await sessionLock(async () => "fallback")).toBe("fallback");
});
