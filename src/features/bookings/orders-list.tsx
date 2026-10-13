"use client";
import { OrderTable } from "@/components/orders/order-table";
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { OrderSummary } from "@/lib/server/customer-policy";
import { FormMessage } from "@/components/ui/form-controls";
import Link from "next/link";
export type OrderPage = {
  items: OrderSummary[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
};
export function OrdersList({ queryV1 = false }: { queryV1?: boolean }) {
  const member = useMember();
  const params = useSearchParams();
  const router = useRouter();
  const search = params.get("search") ?? "";
  const rawOffset = Number(params.get("offset") ?? 0);
  const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  const view =
    queryV1 && ["active", "delivered", "cancelled"].includes(params.get("view") ?? "")
      ? params.get("view")!
      : "all";
  const [draftState, setDraftState] = useState({ source: search, value: search });
  const draft = draftState.source === search ? draftState.value : search;
  function setDraft(value: string) {
    setDraftState({ source: search, value });
  }
  if (draftState.source !== search) setDraftState({ source: search, value: search });
  const query = useQuery({
    queryKey: [member.id, "orders", search, offset, view, queryV1],
    queryFn: ({ signal }) =>
      api<OrderPage>(
        `/api/customer/bookings?limit=20&offset=${offset}&search=${encodeURIComponent(search)}${queryV1 ? `&view=${view}` : ""}`,
        { signal },
      ),
    refetchInterval: 60000,
  });
  const navigate = useCallback(
    (nextOffset: number, text = search, nextView = view, replace = false) => {
      const query = new URLSearchParams({
        search: text,
        offset: String(nextOffset),
        ...(queryV1 ? { view: nextView } : {}),
      });
      router[replace ? "replace" : "push"](`/member/orders?${query}`);
    },
    [queryV1, router, search, view],
  );
  useEffect(() => {
    const nextSearch = draft.trim();
    if (nextSearch === search) return;
    const timeout = window.setTimeout(() => navigate(0, nextSearch, view, true), 250);
    return () => window.clearTimeout(timeout);
  }, [draft, navigate, search, view]);
  useEffect(() => {
    if (query.data && offset > 0 && offset >= query.data.total) {
      const last = Math.max(0, Math.floor((query.data.total - 1) / 20) * 20);
      router.replace(
        `/member/orders?${new URLSearchParams({ search, offset: String(last), ...(queryV1 ? { view } : {}) })}`,
      );
    }
  }, [query.data, offset, search, view, queryV1, router]);
  return (
    <>
      <h1>Orders</h1>
      {queryV1 && (
        <nav className="order-filters" aria-label="Filter orders">
          {["all", "active", "delivered", "cancelled"].map((value) => (
            <button
              key={value}
              className="button secondary"
              aria-pressed={view === value}
              onClick={() => navigate(0, draft.trim(), value)}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </nav>
      )}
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
          <button className="text-button" onClick={() => query.refetch()}>
            Try again
          </button>
        </FormMessage>
      )}
      {query.data && (
        <>
          <div className="result-summary">
            <span>
              {query.data.total} {query.data.total === 1 ? "order" : "orders"}
            </span>
          </div>
          <div className="order-list">
            {query.data.items.length === 0 ? (
              <section className="card empty-panel">
                <h2>{search || view !== "all" ? "No matching orders" : "No orders yet"}</h2>
                <p>
                  {search || view !== "all"
                    ? "No bookings match this search or filter. Try another reference, recipient or address."
                    : "You have not booked a delivery yet. Your orders will appear here once you do."}
                </p>
                {!search && view === "all" && (
                  <Link className="button" href="/member/bookings/new">
                    Book a delivery
                  </Link>
                )}
              </section>
            ) : (
              <div className="orders-table-panel">
                <OrderTable orders={query.data.items} label="Orders" />
              </div>
            )}
          </div>
          <nav className="pagination" aria-label="Order pages">
            <button
              className="button secondary"
              disabled={offset === 0}
              onClick={() => navigate(Math.max(0, offset - 20))}
            >
              Previous
            </button>
            <span>Page {Math.floor(offset / 20) + 1}</span>
            <button
              className="button secondary"
              disabled={!query.data.hasMore}
              onClick={() => navigate(offset + 20)}
            >
              Next
            </button>
          </nav>
        </>
      )}
    </>
  );
}
