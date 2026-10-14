"use client";
import { OrderTable } from "@/components/orders/order-table";
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import {
  matchesOrderView,
  ORDER_VIEWS,
  orderView,
  RECENT_ORDER_LIMIT,
  type OrderPage,
  type OrderView,
} from "@/lib/api/bookings";
import { FormMessage } from "@/components/ui/form-controls";
import Link from "next/link";
import { useRecentOrders } from "./recent-orders";

const PAGE_SIZE = 20;

export function OrdersList() {
  const member = useMember();
  const params = useSearchParams();
  const router = useRouter();
  const search = params.get("search") ?? "";
  const rawOffset = Number(params.get("offset") ?? 0);
  const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const view = orderView(params.get("view"));
  const [draftState, setDraftState] = useState({ source: search, value: search });
  const draft = draftState.source === search ? draftState.value : search;
  function setDraft(value: string) {
    setDraftState({ source: search, value });
  }
  if (draftState.source !== search) setDraftState({ source: search, value: search });

  // "All" pages through every order on the backend. The backend has no status
  // filter, so the other views filter the most recent orders here, as the
  // mobile app does.
  const allOrders = useQuery({
    queryKey: [member.id, "orders", "page", search, offset],
    queryFn: ({ signal }) =>
      api<OrderPage>(
        `/api/customer/bookings?limit=${PAGE_SIZE}&offset=${offset}&search=${encodeURIComponent(search)}`,
        { signal },
      ),
    enabled: view === "all",
    refetchInterval: 60000,
  });
  const recent = useRecentOrders(search, view !== "all");
  const query = view === "all" ? allOrders : recent;
  const filtered =
    view === "all"
      ? undefined
      : recent.data?.items.filter((order) => matchesOrderView(order.currentStatus, view));
  const total = view === "all" ? allOrders.data?.total : filtered?.length;
  const items =
    view === "all" ? allOrders.data?.items : filtered?.slice(offset, offset + PAGE_SIZE);
  const hasMore =
    view === "all" ? allOrders.data?.hasMore : (filtered?.length ?? 0) > offset + PAGE_SIZE;
  const filterIsPartial = view !== "all" && recent.data?.hasMore;

  const navigate = useCallback(
    (nextOffset: number, text = search, nextView: OrderView = view, replace = false) => {
      const query = new URLSearchParams({ search: text, offset: String(nextOffset) });
      if (nextView !== "all") query.set("view", nextView);
      router[replace ? "replace" : "push"](`/member/orders?${query}`);
    },
    [router, search, view],
  );
  useEffect(() => {
    const nextSearch = draft.trim();
    if (nextSearch === search) return;
    const timeout = window.setTimeout(() => navigate(0, nextSearch, view, true), 250);
    return () => window.clearTimeout(timeout);
  }, [draft, navigate, search, view]);
  useEffect(() => {
    if (total !== undefined && offset > 0 && offset >= total) {
      navigate(Math.max(0, Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE), search, view, true);
    }
  }, [total, offset, search, view, navigate]);

  const filtering = Boolean(search) || view !== "all";
  return (
    <>
      <h1>Orders</h1>
      <nav className="order-filters" aria-label="Filter orders">
        {ORDER_VIEWS.map(({ value, label }) => (
          <button
            type="button"
            key={value}
            className="button secondary"
            aria-pressed={view === value}
            onClick={() => navigate(0, draft.trim(), value)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="search-form" role="search">
        <label className="sr-only" htmlFor="order-search">
          Search orders
        </label>
        <input
          id="order-search"
          type="search"
          maxLength={200}
          placeholder="Reference, recipient or address"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      {query.isPending && <p role="status">Loading orders...</p>}
      {query.error && (
        <FormMessage>
          {query.error.message}{" "}
          <button type="button" className="text-button" onClick={() => query.refetch()}>
            Try again
          </button>
        </FormMessage>
      )}
      {items && total !== undefined && (
        <>
          <div className="result-summary">
            <span>
              {total} {total === 1 ? "order" : "orders"}
            </span>
          </div>
          {filterIsPartial && (
            <p className="muted">
              This filter covers your {RECENT_ORDER_LIMIT} most recent orders. Search by reference
              to find an older one.
            </p>
          )}
          <div className="order-list">
            {items.length === 0 ? (
              <section className="card empty-panel">
                <h2>{filtering ? "No matching orders" : "No orders yet"}</h2>
                <p>
                  {filtering
                    ? "No bookings match this search or filter. Try another reference, recipient or address."
                    : "You have not booked a delivery yet. Your orders will appear here once you do."}
                </p>
                {!filtering && (
                  <Link className="button" href="/member/bookings/new">
                    Book a delivery
                  </Link>
                )}
              </section>
            ) : (
              <div className="orders-table-panel">
                <OrderTable orders={items} label="Orders" />
              </div>
            )}
          </div>
          <nav className="pagination" aria-label="Order pages">
            <button
              type="button"
              className="button secondary"
              disabled={offset === 0}
              onClick={() => navigate(Math.max(0, offset - PAGE_SIZE))}
            >
              Previous
            </button>
            <span>Page {Math.floor(offset / PAGE_SIZE) + 1}</span>
            <button
              type="button"
              className="button secondary"
              disabled={!hasMore}
              onClick={() => navigate(offset + PAGE_SIZE)}
            >
              Next
            </button>
          </nav>
        </>
      )}
    </>
  );
}
