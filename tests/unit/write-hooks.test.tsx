// @vitest-environment jsdom
// The site's write rule for orders and the account: read first, send once,
// never resend, and read again when the result is unknown.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import { canCancel } from "@/lib/api/order-actions";
import { useOrderWrite, bookingKey } from "@/features/order-detail/use-order-write";
import { useAccountWrite } from "@/features/profile/account-write";
import type { OrderDetail } from "@/lib/api/bookings";
import type { MemberProfile } from "@/lib/api/contracts";

const refresh = vi.fn();
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  api: vi.fn(),
}));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => ({ id: "member" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/session/browser", () => ({
  sessionLock: (action: () => Promise<unknown>) => action(),
}));
afterEach(cleanup);

function wrapperWith(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const order = { id: "o1", currentStatus: "confirmed" } as OrderDetail;
const cancelled = { id: "o1", currentStatus: "cancelled" } as OrderDetail;

function cancelWrite(send: () => Promise<unknown>) {
  return {
    allowed: (fresh: OrderDetail) => canCancel(fresh.currentStatus),
    verb: "cancelled",
    send,
    apply: (fresh: OrderDetail) => ({ ...fresh, currentStatus: "cancelled" }),
    happened: (current: OrderDetail) => current.currentStatus === "cancelled",
  };
}

function renderOrderWrite() {
  const client = new QueryClient();
  const hook = renderHook(() => useOrderWrite(order), { wrapper: wrapperWith(client) });
  return { client, hook };
}

describe("order writes", () => {
  it("sends once and puts the result in the cached order", async () => {
    vi.mocked(api).mockResolvedValueOnce(order);
    const send = vi.fn().mockResolvedValue(undefined);
    const { client, hook } = renderOrderWrite();
    let result;
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(send));
    });
    expect(result).toEqual({ outcome: "done", message: "" });
    expect(send).toHaveBeenCalledTimes(1);
    expect(client.getQueryData<OrderDetail>(bookingKey("member", "o1"))?.currentStatus).toBe(
      "cancelled",
    );
  });
  it.each([
    ["out_for_pickup", "out for pickup"],
    ["batched", "batched"],
    ["assigned", "assigned"],
  ])("refuses cancellation without sending when a fresh read is %s", async (status, label) => {
    vi.mocked(api).mockResolvedValueOnce({ ...order, currentStatus: status });
    const send = vi.fn();
    const { client, hook } = renderOrderWrite();
    let result;
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(send));
    });
    expect(send).not.toHaveBeenCalled();
    expect(result).toEqual({
      outcome: "refused",
      message: `This booking can no longer be cancelled. It is now ${label}.`,
      stale: true,
    });
    expect(hook.result.current.error).toContain("no longer be cancelled");
    expect(client.getQueryData<OrderDetail>(bookingKey("member", "o1"))?.currentStatus).toBe(
      status,
    );
  });
  it("shows the backend's refusal and does not read again", async () => {
    vi.mocked(api).mockResolvedValueOnce(order);
    const send = vi.fn().mockRejectedValue(new ClientError("Too late to cancel.", 409));
    const { hook } = renderOrderWrite();
    let result;
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(send));
    });
    expect(result).toEqual({ outcome: "refused", message: "Too late to cancel." });
    expect(api).toHaveBeenCalledTimes(1);
  });
  it("shows the message when the first read fails, before anything is sent", async () => {
    vi.mocked(api).mockRejectedValueOnce(new ClientError("Please sign in to continue.", 401));
    const send = vi.fn();
    const { hook } = renderOrderWrite();
    let result;
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(send));
    });
    expect(result).toEqual({ outcome: "refused", message: "Please sign in to continue." });
    expect(send).not.toHaveBeenCalled();
  });
  it("reads the order again after a lost response and reports what is true", async () => {
    vi.mocked(api).mockResolvedValueOnce(order).mockResolvedValueOnce(cancelled);
    const lost = vi.fn().mockRejectedValue(new ClientError("Service unavailable", 503));
    const { hook } = renderOrderWrite();
    let result;
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(lost));
    });
    expect(result).toEqual({ outcome: "done", message: "" });
    expect(lost).toHaveBeenCalledTimes(1);

    vi.mocked(api).mockResolvedValueOnce(order).mockResolvedValueOnce(order);
    const dropped = vi.fn().mockRejectedValue(new TypeError("Load failed"));
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(dropped));
    });
    expect(result).toMatchObject({ outcome: "uncertain" });
    expect(dropped).toHaveBeenCalledTimes(1);

    vi.mocked(api).mockResolvedValueOnce(order).mockRejectedValueOnce(new TypeError("offline"));
    const offline = vi.fn().mockRejectedValue(new ClientError("offline", 0));
    await act(async () => {
      result = await hook.result.current.run(cancelWrite(offline));
    });
    expect(result).toMatchObject({ outcome: "uncertain" });
    expect(hook.result.current.error).toBe(
      "We couldn't confirm whether this went through. The order shows its latest status.",
    );
  });
  it("ignores a second write while one is running", async () => {
    let finish: (value: OrderDetail) => void = () => undefined;
    vi.mocked(api).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const send = vi.fn().mockResolvedValue(undefined);
    const { hook } = renderOrderWrite();
    let first: Promise<unknown> = Promise.resolve();
    let second;
    await act(async () => {
      first = hook.result.current.run(cancelWrite(send));
      second = await hook.result.current.run(cancelWrite(send));
    });
    expect(second).toEqual({ outcome: "refused", message: "" });
    await act(async () => {
      finish(order);
      await first;
    });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

const profile = { id: "member", fullName: "Maria Santos" } as MemberProfile;

function renderAccountWrite() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useAccountWrite(), { wrapper: wrapperWith(client) });
}

describe("account writes", () => {
  it("saves once and refreshes the page, except after a password change", async () => {
    refresh.mockClear();
    vi.mocked(api).mockResolvedValue({ ok: true });
    const hook = renderAccountWrite();
    await act(async () => {
      expect(await hook.result.current.run("profile", "PATCH", { fullName: "M" })).toEqual({
        ok: true,
      });
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      await hook.result.current.run("change-password", "POST", {});
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("shows a refusal, and calls onLost when a lost write cannot be checked", async () => {
    const hook = renderAccountWrite();
    vi.mocked(api).mockRejectedValueOnce(new ClientError("Current password is wrong.", 400));
    await act(async () => {
      await hook.result.current.run("change-password", "POST", {});
    });
    expect(hook.result.current.error).toBe("Current password is wrong.");
    const onLost = vi.fn();
    vi.mocked(api).mockRejectedValueOnce(new ClientError("Bad gateway", 502));
    await act(async () => {
      await hook.result.current.run("change-password", "POST", {}, { onLost });
    });
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(hook.result.current.uncertain).toBe(false);
  });
  it("locks after a lost write and checks the account once", async () => {
    refresh.mockClear();
    const hook = renderAccountWrite();
    const matches = (saved: MemberProfile) => saved.fullName === "Maria Cruz";
    vi.mocked(api).mockRejectedValueOnce(new TypeError("Load failed"));
    await act(async () => {
      await hook.result.current.run("profile", "PATCH", {}, { matches });
    });
    expect(hook.result.current.uncertain).toBe(true);
    // Nothing is resent while the result is unknown.
    await act(async () => {
      expect(await hook.result.current.run("profile", "PATCH", {}, { matches })).toBeUndefined();
    });
    expect(api).toHaveBeenCalledTimes(1);

    vi.mocked(api).mockResolvedValueOnce({ profile: { ...profile, fullName: "Maria Cruz" } });
    await act(async () => {
      expect(await hook.result.current.check()).toBe(true);
    });
    expect(hook.result.current.uncertain).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      expect(await hook.result.current.check()).toBe(false);
    });
  });
  it("says when the lost change was not saved, or could not be checked", async () => {
    const hook = renderAccountWrite();
    const matches = (saved: MemberProfile) => saved.fullName === "Maria Cruz";
    vi.mocked(api).mockRejectedValueOnce(new ClientError("Service unavailable", 503));
    await act(async () => {
      await hook.result.current.run("profile", "PATCH", {}, { matches });
    });
    vi.mocked(api).mockResolvedValueOnce({ profile });
    await act(async () => {
      expect(await hook.result.current.check()).toBe(false);
    });
    expect(hook.result.current.error).toBe(
      "Your change wasn't saved. Check the details and try again.",
    );

    vi.mocked(api).mockRejectedValueOnce(new ClientError("offline", 0));
    await act(async () => {
      await hook.result.current.run("profile", "PATCH", {}, { matches });
    });
    vi.mocked(api).mockRejectedValueOnce(new TypeError("offline"));
    await act(async () => {
      expect(await hook.result.current.check()).toBe(false);
    });
    expect(hook.result.current.error).toBe("We couldn't check. Try again when you're back online.");
  });
  it("reloads when another account is now signed in", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const hook = renderAccountWrite();
    vi.mocked(api).mockRejectedValueOnce(new TypeError("Load failed"));
    await act(async () => {
      await hook.result.current.run("profile", "PATCH", {}, { matches: () => true });
    });
    vi.mocked(api).mockResolvedValueOnce({ profile: { ...profile, id: "someone-else" } });
    await act(async () => {
      expect(await hook.result.current.check()).toBe(false);
    });
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
