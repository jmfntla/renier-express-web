// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  token: vi.fn(),
  remove: vi.fn(),
  supported: vi.fn(),
  close: vi.fn(),
  listen: vi.fn(),
  apps: vi.fn(),
  initialize: vi.fn(),
  unsubscribe: vi.fn(),
  unregister: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ api: mocks.api }));
vi.mock("firebase/app", () => ({ getApps: mocks.apps, initializeApp: mocks.initialize }));
vi.mock("firebase/messaging", () => ({
  isSupported: mocks.supported,
  getMessaging: () => ({}),
  getToken: mocks.token,
  deleteToken: mocks.remove,
  onMessage: mocks.listen,
}));
import {
  disableBrowserPush,
  registerBrowserPush,
  localPushCleanup,
  supportsPush,
  pushLock,
  listenToPush,
} from "@/lib/push/browser";
import { parsePushData, notificationDestination } from "@/lib/push/message";
const status = {
  available: true,
  registered: false,
  config: { apiKey: "fixture" },
  vapidKey: "fixture",
};
let registration: object;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.apps.mockReturnValue([]);
  mocks.initialize.mockReturnValue({});
  mocks.supported.mockResolvedValue(true);
  mocks.token.mockResolvedValue("fcm-token");
  mocks.remove.mockResolvedValue(true);
  mocks.unsubscribe.mockResolvedValue(true);
  mocks.api.mockResolvedValue({ registered: true, profileId: "member-a" });
  registration = {
    scope: new URL("/push/", window.location.origin).href,
    active: {},
    getNotifications: async () => [{ close: mocks.close }],
    pushManager: { getSubscription: async () => ({ unsubscribe: mocks.unsubscribe }) },
    unregister: mocks.unregister,
  };
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted" });
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_: string, fn: () => unknown) => fn() },
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      register: vi.fn().mockResolvedValue(registration),
      getRegistration: vi.fn().mockResolvedValue(registration),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());
it("registers the explicit worker and binds the returned token to the current account", async () => {
  await registerBrowserPush("member-a", status);
  expect(navigator.serviceWorker.register).toHaveBeenCalledWith("/push/worker.js", {
    scope: "/push/",
    updateViaCache: "none",
  });
  expect(mocks.token).toHaveBeenCalledWith(
    {},
    { vapidKey: "fixture", serviceWorkerRegistration: registration },
  );
  expect(mocks.api).toHaveBeenCalledWith("/api/push", {
    method: "POST",
    body: { token: "fcm-token", profileId: "member-a" },
  });
});
it("does not request a token when notification permission is denied", async () => {
  vi.stubGlobal("Notification", { permission: "denied" });
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("Allow notifications");
  expect(mocks.token).not.toHaveBeenCalled();
});
it("failed binding deletes the Firebase token rather than leaving a newly registered target", async () => {
  mocks.api
    .mockResolvedValueOnce({ profileId: "member-a" })
    .mockRejectedValueOnce(new Error("unavailable"));
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("unavailable");
  expect(mocks.remove).toHaveBeenCalledOnce();
});
it("disable closes notifications, deletes Firebase token and unsubscribes before server unregister", async () => {
  await disableBrowserPush("member-a", status);
  expect(mocks.close).toHaveBeenCalledOnce();
  expect(mocks.remove).toHaveBeenCalledOnce();
  expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  expect(mocks.unregister).toHaveBeenCalledOnce();
  expect(mocks.api).toHaveBeenCalledWith("/api/push", {
    method: "DELETE",
    body: { profileId: "member-a" },
  });
  expect(mocks.remove.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.api.mock.invocationCallOrder[1],
  );
});
it("cleanup still removes a subscription when configuration or session is unavailable", async () => {
  mocks.api.mockRejectedValueOnce(new Error("expired"));
  await localPushCleanup();
  expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  expect(mocks.unregister).toHaveBeenCalledOnce();
});
it("cleanup failure stops the dependent logout or disable operation", async () => {
  mocks.remove.mockRejectedValueOnce(new Error("unavailable"));
  await expect(disableBrowserPush("member-a", status)).rejects.toThrow("unavailable");
  expect(mocks.api).toHaveBeenCalledTimes(1);
});
it("drops malformed routing data and ignores arbitrary payload URLs", () => {
  expect(parsePushData({ profileId: "a", eventId: "e", orderId: "../other" })).toBeNull();
  expect(parsePushData({ profileId: "a", eventId: "e", url: "https://evil.invalid" })).toEqual({
    profileId: "a",
    eventId: "e",
  });
  expect(notificationDestination("https://evil.invalid")).toBeNull();
  expect(notificationDestination("/member/bookings/order-1")).toBe("/member/bookings/order-1");
});

it("a stale tab cannot touch the next account's Firebase subscription", async () => {
  mocks.api.mockResolvedValue({ profileId: "member-b" });
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("Your account changed");
  await expect(disableBrowserPush("member-a", status)).rejects.toThrow("Your account changed");
  expect(mocks.token).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.unsubscribe).not.toHaveBeenCalled();
});

it("a delayed renewal cannot re-enable push after another tab disables it", async () => {
  mocks.api.mockResolvedValue({ profileId: "member-a", registered: false });
  expect(await registerBrowserPush("member-a", status, true)).toBe(false);
  expect(mocks.token).not.toHaveBeenCalled();
});

it("checks browser support and serializes push changes with and without Web Locks", async () => {
  expect(supportsPush()).toBe(true);
  expect(await pushLock(async () => "locked")).toBe("locked");
  Object.defineProperty(navigator, "locks", { configurable: true, value: undefined });
  expect(supportsPush()).toBe(false);
  expect(await pushLock(async () => "fallback")).toBe("fallback");
  vi.stubGlobal("isSecureContext", false);
  expect(supportsPush()).toBe(false);
});
it("refuses missing Firebase config, unsupported SDKs and empty tokens", async () => {
  await expect(
    registerBrowserPush("member-a", { available: true, registered: false }),
  ).rejects.toThrow("currently unavailable");
  mocks.supported.mockResolvedValueOnce(false);
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("not supported");
  mocks.token.mockResolvedValueOnce("");
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("Could not register");
});
it("reuses the named Firebase app and forwards foreground messages", async () => {
  const app = { name: "renier-web-push" };
  mocks.apps.mockReturnValue([app]);
  const unsubscribe = vi.fn();
  mocks.listen.mockReturnValue(unsubscribe);
  const listener = vi.fn();
  expect(await listenToPush(status, listener)).toBe(unsubscribe);
  expect(mocks.listen).toHaveBeenCalledWith({}, listener);
  expect(mocks.initialize).not.toHaveBeenCalled();
});
it("waits for worker activation and refuses missing or redundant workers", async () => {
  const worker = { state: "activated", addEventListener: vi.fn(), removeEventListener: vi.fn() };
  Object.assign(registration, { active: null, installing: worker });
  expect(await registerBrowserPush("member-a", status)).toBe(true);
  expect(worker.removeEventListener).toHaveBeenCalledWith("statechange", expect.any(Function));
  worker.state = "redundant";
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("worker could not start");
  Object.assign(registration, { installing: null, waiting: null });
  await expect(registerBrowserPush("member-a", status)).rejects.toThrow("worker could not start");
});
it("times out an installing worker without leaving its listener behind", async () => {
  vi.useFakeTimers();
  const worker = { state: "installing", addEventListener: vi.fn(), removeEventListener: vi.fn() };
  Object.assign(registration, { active: null, installing: null, waiting: worker });
  try {
    const pending = registerBrowserPush("member-a", status);
    const assertion = expect(pending).rejects.toThrow("took too long");
    await vi.advanceTimersByTimeAsync(15000);
    await assertion;
    expect(worker.removeEventListener).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
it("cleanup ignores other scopes and absent registrations, and reports failed unsubscribe", async () => {
  vi.mocked(navigator.serviceWorker.getRegistration).mockResolvedValueOnce(undefined);
  await localPushCleanup();
  Object.assign(registration, { scope: "https://other.invalid/push/" });
  await localPushCleanup();
  expect(mocks.unregister).not.toHaveBeenCalled();
  Object.assign(registration, { scope: new URL("/push/", window.location.origin).href });
  mocks.unsubscribe.mockResolvedValueOnce(false);
  await expect(localPushCleanup(status)).rejects.toThrow("could not be disconnected");
  expect(mocks.unregister).not.toHaveBeenCalled();
});
it("cleanup tolerates browsers without workers and already absent subscriptions", async () => {
  Object.assign(registration, { pushManager: { getSubscription: async () => null } });
  await localPushCleanup(status);
  expect(mocks.unsubscribe).not.toHaveBeenCalled();
  expect(mocks.unregister).toHaveBeenCalledOnce();
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "serviceWorker")!;
  Reflect.deleteProperty(navigator, "serviceWorker");
  try {
    await localPushCleanup();
  } finally {
    Object.defineProperty(navigator, "serviceWorker", descriptor);
  }
});
