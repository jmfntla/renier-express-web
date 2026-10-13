// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  register: vi.fn(),
  disable: vi.fn(),
  listen: vi.fn(),
  permission: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ api: mocks.api }));
vi.mock("@/lib/push/browser", () => ({
  supportsPush: () => true,
  pushLock: (work: () => unknown) => work(),
  registerBrowserPush: mocks.register,
  disableBrowserPush: mocks.disable,
  listenToPush: mocks.listen,
}));
import { BrowserPushProvider, BrowserPushSettings } from "@/features/notifications/browser-push";
let registered: boolean;
let listener: (payload: unknown) => Promise<void>;
const renderSettings = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BrowserPushProvider profileId="member-a">
        <BrowserPushSettings />
      </BrowserPushProvider>
    </QueryClientProvider>,
  );
beforeEach(() => {
  vi.resetAllMocks();
  registered = false;
  vi.stubGlobal("Notification", { permission: "default", requestPermission: mocks.permission });
  mocks.permission.mockImplementation(async () => {
    Object.defineProperty(Notification, "permission", { configurable: true, value: "granted" });
    return "granted";
  });
  mocks.register.mockImplementation(async () => {
    registered = true;
    return true;
  });
  mocks.disable.mockImplementation(async () => {
    registered = false;
  });
  mocks.listen.mockImplementation(async (_: unknown, cb: typeof listener) => {
    listener = cb;
    return () => {};
  });
  mocks.api.mockImplementation(async (path: string) =>
    path === "/api/push"
      ? { available: true, registered, config: { apiKey: "fixture" }, vapidKey: "fixture" }
      : { destination: "/member?notifications=open" },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("requests permission only on explicit enable and allows device-only disable", async () => {
  renderSettings();
  const enable = await screen.findByRole("button", {
    name: "Enable notifications in this browser",
  });
  expect(mocks.permission).not.toHaveBeenCalled();
  expect(mocks.register).not.toHaveBeenCalled();
  fireEvent.click(enable);
  const disable = await screen.findByRole("button", { name: "Disable browser notifications" });
  expect(mocks.permission).toHaveBeenCalledOnce();
  expect(mocks.register).toHaveBeenCalledWith("member-a", expect.any(Object));
  fireEvent.click(disable);
  await screen.findByRole("button", { name: "Enable notifications in this browser" });
  expect(mocks.disable).toHaveBeenCalled();
  expect(mocks.api.mock.calls.some((call) => call[0].includes("notification-preferences"))).toBe(
    false,
  );
});
it("permission denial makes no token registration and explains browser settings", async () => {
  mocks.permission.mockResolvedValue("denied");
  renderSettings();
  fireEvent.click(
    await screen.findByRole("button", { name: "Enable notifications in this browser" }),
  );
  await screen.findByText(/Notifications are blocked/);
  expect(mocks.register).not.toHaveBeenCalled();
});
it("foreground updates deduplicate and reject messages for another account", async () => {
  Object.defineProperty(Notification, "permission", { configurable: true, value: "granted" });
  registered = true;
  renderSettings();
  await waitFor(() => expect(mocks.listen).toHaveBeenCalled());
  const before = mocks.api.mock.calls.length;
  await listener({ data: { profileId: "member-b", eventId: "event-b" } });
  expect(mocks.api.mock.calls.length).toBe(before);
  const data = { profileId: "member-a", eventId: "event-a" };
  await listener({ data });
  await listener({ data });
  await screen.findByRole("link", { name: "Open update" });
  expect(mocks.api.mock.calls.filter((call) => call[0] === "/api/push/validate")).toHaveLength(1);
});
it("a failed device operation shows recovery without changing account preferences", async () => {
  mocks.register.mockRejectedValue(new Error("unavailable"));
  renderSettings();
  fireEvent.click(
    await screen.findByRole("button", { name: "Enable notifications in this browser" }),
  );
  await screen.findByRole("alert");
  expect(registered).toBe(false);
});
