// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useRecentOrders } from "@/features/bookings/recent-orders";
vi.mock("@/lib/api/client", () => ({ api: vi.fn() }));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => ({ id: "member" }) }));
afterEach(cleanup);
it("uses the member key, backend page limit and encoded optional search; disabled hooks do not load", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  vi.mocked(api).mockResolvedValue({ items: [], total: 0 });
  const { result, rerender, unmount } = renderHook(
    ({ search, enabled }) => useRecentOrders(search, enabled),
    { initialProps: { search: "", enabled: false }, wrapper },
  );
  expect(api).not.toHaveBeenCalled();
  rerender({ search: "", enabled: true });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(api).toHaveBeenCalledWith("/api/customer/bookings?limit=200&offset=0", {
    signal: expect.any(AbortSignal),
  });
  rerender({ search: "Jose & parcel", enabled: true });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(api).toHaveBeenLastCalledWith(
    "/api/customer/bookings?limit=200&offset=0&search=Jose+%26+parcel",
    { signal: expect.any(AbortSignal) },
  );
  unmount();
  client.clear();
});
