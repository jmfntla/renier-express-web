import { beforeEach, expect, it, vi } from "vitest";
import { build } from "esbuild";
import vm from "node:vm";
let background: (payload: unknown) => Promise<void>;
let click: (event: unknown) => void;
let push: (event: unknown) => void;
let fetchMock: ReturnType<typeof vi.fn>,
  show: ReturnType<typeof vi.fn>,
  open: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  fetchMock = vi.fn().mockResolvedValue(Response.json({ destination: "/member/bookings/order-1" }));
  show = vi.fn();
  open = vi.fn();
  const result = await build({
    entryPoints: ["src/push/worker.ts"],
    bundle: true,
    write: false,
    format: "iife",
    define: { PUSH_CONFIG: JSON.stringify({ apiKey: "fixture" }) },
    plugins: [
      {
        name: "fixture-firebase",
        setup(build) {
          build.onResolve({ filter: /^firebase\// }, (args) => ({
            path: args.path,
            namespace: "fixture",
          }));
          build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents:
              "export const initializeApp=()=>({}); export const getMessaging=()=>({}); export const onBackgroundMessage=(_, cb)=>globalThis.capture(cb);",
            loader: "js",
          }));
        },
      },
    ],
  });
  const worker = {
    location: { origin: "https://web.example.invalid" },
    addEventListener: (type: string, cb: (event: unknown) => void) => {
      if (type === "notificationclick") click = cb;
      if (type === "push") push = cb;
    },
    clients: { matchAll: async () => [], openWindow: open, claim: vi.fn() },
    registration: { getNotifications: async () => [], showNotification: show },
  };
  vm.runInNewContext(result.outputFiles[0].text, {
    self: worker,
    capture: (cb: typeof background) => {
      background = cb;
    },
    fetch: fetchMock,
    AbortSignal,
    URL,
    Set,
    console,
  });
});
const data = { profileId: "member-a", eventId: "event-1", orderId: "order-1" };
it("background handler validates and displays one generic notification for duplicate delivery", async () => {
  await background({ data });
  await background({ data });
  expect(show).toHaveBeenCalledOnce();
  expect(show.mock.calls[0][0]).toBe("Renier Express");
  expect(show.mock.calls[0][1]).toEqual({
    body: "You have a new account update. Open Renier Express to view it.",
    tag: "renier-event-1",
    data,
  });
  expect(fetchMock.mock.calls[0][1]).toMatchObject({
    credentials: "same-origin",
    cache: "no-store",
  });
});
it("denied or malformed payloads do not display a notification", async () => {
  fetchMock.mockResolvedValue(Response.json({}, { status: 403 }));
  await background({ data });
  await background({ data: { ...data, eventId: "bad/id" } });
  expect(show).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledOnce();
});
it("click revalidates ownership and only opens a safe local order destination", async () => {
  let done!: Promise<void>;
  const close = vi.fn();
  click({
    stopImmediatePropagation: vi.fn(),
    notification: { close, data },
    waitUntil: (work: Promise<void>) => {
      done = work;
    },
  });
  await done;
  expect(close).toHaveBeenCalledOnce();
  expect(open).toHaveBeenCalledWith("https://web.example.invalid/member/bookings/order-1");
});
it("session expiry or hostile response prevents click navigation", async () => {
  for (const response of [
    Response.json({}, { status: 401 }),
    Response.json({ destination: "https://evil.invalid" }),
  ]) {
    fetchMock.mockResolvedValueOnce(response);
    let done!: Promise<void>;
    click({
      stopImmediatePropagation: vi.fn(),
      notification: { close: vi.fn(), data },
      waitUntil: (work: Promise<void>) => {
        done = work;
      },
    });
    await done;
  }
  expect(open).not.toHaveBeenCalled();
});

it("blocks legacy automatic notification payloads before Firebase can display private content", () => {
  const stop = vi.fn();
  push({
    data: { json: () => ({ data, notification: { title: "Private legacy title" } }) },
    stopImmediatePropagation: stop,
  });
  expect(stop).toHaveBeenCalledOnce();
  stop.mockClear();
  push({ data: { json: () => ({ data }) }, stopImmediatePropagation: stop });
  expect(stop).not.toHaveBeenCalled();
});
