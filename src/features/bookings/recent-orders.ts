"use client";
import { useQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { OrderPage } from "@/lib/api/bookings";
import { RECENT_ORDER_LIMIT } from "@/lib/api/order-rules";

/**
 * The member's most recent orders (up to the backend's page limit), optionally
 * narrowed by the backend search. Home, Profile and the Orders filters group
 * these on the page, as the mobile app does.
 */
export function useRecentOrders(search = "", enabled = true) {
  const member = useMember();
  return useQuery({
    queryKey: [member.id, "orders", "recent", search],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ limit: String(RECENT_ORDER_LIMIT), offset: "0" });
      if (search) query.set("search", search);
      return api<OrderPage>(`/api/customer/bookings?${query}`, { signal });
    },
    enabled,
    refetchInterval: 60000,
  });
}
