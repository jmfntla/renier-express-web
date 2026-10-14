import { afterEach, expect, it, vi } from "vitest";
import { api, announceSessionChange, ClientError } from "@/lib/api/client";

afterEach(() => vi.unstubAllGlobals());
it("uses same-origin credentials, no-store and mutation headers without retrying", async () => {
  vi.stubGlobal("navigator", { onLine: true });
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ saved: true }));
  vi.stubGlobal("fetch", fetcher);
  const controller = new AbortController();
  expect(
    await api("/api/test", { method: "PATCH", body: { name: "Jose" }, signal: controller.signal }),
  ).toEqual({ saved: true });
  expect(fetcher).toHaveBeenCalledExactlyOnceWith("/api/test", {
    method: "PATCH",
    body: '{"name":"Jose"}',
    signal: controller.signal,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "x-renier-request": "1", "Content-Type": "application/json" },
  });
  const form = new FormData();
  form.set("file", "photo");
  await api("/api/upload", { method: "POST", form });
  expect(fetcher.mock.calls[1][1].body).toBe(form);
  expect(fetcher.mock.calls[1][1].headers).not.toHaveProperty("Content-Type");
});
it("blocks offline writes, permits reads and preserves backend error messages", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      Response.json({ message: "That code has expired.", code: "EXPIRED" }, { status: 400 }),
    );
  vi.stubGlobal("fetch", fetcher);
  await expect(api("/api/test", { method: "POST" })).rejects.toMatchObject({
    status: 409,
    code: "OFFLINE",
  });
  expect(fetcher).not.toHaveBeenCalled();
  await expect(api("/api/test")).rejects.toMatchObject({
    message: "That code has expired.",
    status: 400,
    code: "EXPIRED",
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("distinguishes unreadable success, unreadable failure and network failure", async () => {
  vi.stubGlobal("navigator", undefined);
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("html"))
    .mockResolvedValueOnce(new Response("html", { status: 503 }))
    .mockRejectedValueOnce(new Error("network"));
  vi.stubGlobal("fetch", fetcher);
  await expect(api("/api/test")).rejects.toMatchObject({ status: 502, code: "CONTRACT" });
  await expect(api("/api/test")).rejects.toMatchObject({
    status: 503,
    message: "The request could not be completed.",
  });
  await expect(api("/api/test")).rejects.toBeInstanceOf(ClientError);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("broadcasts only a change signal and timestamp and tolerates blocked browser storage", () => {
  const postMessage = vi.fn();
  const close = vi.fn();
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      postMessage = postMessage;
      close = close;
    },
  );
  const setItem = vi.fn();
  vi.stubGlobal("localStorage", { setItem });
  announceSessionChange();
  expect(postMessage).toHaveBeenCalledWith("changed");
  expect(close).toHaveBeenCalledTimes(1);
  expect(setItem).toHaveBeenCalledWith("renier-session-event", expect.stringMatching(/^\d+$/));
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      constructor() {
        throw new Error("blocked");
      }
    },
  );
  setItem.mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(announceSessionChange).not.toThrow();
});
