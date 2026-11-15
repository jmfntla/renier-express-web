"use client";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { OrderPage } from "@/lib/api/bookings";
import {
  matchesOrderView,
  ORDER_VIEWS,
  orderView,
  RECENT_ORDER_LIMIT,
  type OrderView,
} from "@/lib/api/order-rules";
import { Button, ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { OrderCard } from "@/components/orders/order-card";
import { OrderTable } from "@/components/orders/order-table";
import { orderFact } from "@/lib/api/order-facts";
import { useRecentOrders } from "./recent-orders";

export const ORDERS_PAGE_SIZE = 20;

const emptyView: Record<OrderView, string> = {
  all: "No orders yet",
  active: "No ongoing orders",
  delivered: "No delivered orders",
  cancelled: "No cancelled orders",
};

// The app's messages under "No orders found" (member_orders_screen.dart).
const SEARCH_EMPTY = "No bookings match your search. Try another reference, recipient or address.";

function pageNumber(value: string | null) {
  const number = Number(value ?? 1);
  return Number.isSafeInteger(number) && number >= 1 ? number : 1;
}

/**
 * The Orders page (orders-and-booking.md §2.2, Figma screens 05 and 19).
 * The navbar search fills ?search=; the filters are mobile's four. "All"
 * pages through every order on the backend; the backend has no status filter,
 * so the other views filter the most recent orders here, as mobile does.
 */
export function OrdersList() {
  const member = useMember();
  const params = useSearchParams();
  const router = useRouter();
  const search = params.get("search")?.trim() ?? "";
  const page = pageNumber(params.get("page"));
  const view = orderView(params.get("view"));
  const offset = (page - 1) * ORDERS_PAGE_SIZE;

  const allOrders = useQuery({
    queryKey: [member.id, "orders", "page", search, offset],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        limit: String(ORDERS_PAGE_SIZE),
        offset: String(offset),
      });
      if (search) query.set("search", search);
      return api<OrderPage>(`/api/customer/bookings?${query}`, { signal });
    },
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
    view === "all" ? allOrders.data?.items : filtered?.slice(offset, offset + ORDERS_PAGE_SIZE);
  const pages = total === undefined ? 1 : Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE));
  const filterIsPartial = view !== "all" && Boolean(recent.data?.hasMore);

  function go(next: { view?: OrderView; page?: number; search?: string }, replace = false) {
    const query = new URLSearchParams();
    const nextSearch = next.search ?? search;
    const nextView = next.view ?? view;
    const nextPage = next.page ?? 1;
    if (nextSearch) query.set("search", nextSearch);
    if (nextView !== "all") query.set("view", nextView);
    if (nextPage > 1) query.set("page", String(nextPage));
    const suffix = query.size ? `?${query}` : "";
    router[replace ? "replace" : "push"](`/member/orders${suffix}`);
  }

  // A page past the end (for example after orders were removed) goes to the last page.
  useEffect(() => {
    if (total === undefined || page <= pages) return;
    const query = new URLSearchParams(params);
    if (pages > 1) query.set("page", String(pages));
    else query.delete("page");
    router.replace(`/member/orders${query.size ? `?${query}` : ""}`);
  }, [total, page, pages, params, router]);

  const noOrdersAtAll = view === "all" && !search && total === 0;
  const filtering = Boolean(search) || view !== "all";

  return (
    <div className="page orders">
      <div className="page-head">
        <h1>Orders</h1>
        {!noOrdersAtAll && <ButtonLink href="/member/bookings/new">Book a delivery</ButtonLink>}
      </div>

      {noOrdersAtAll ? (
        <section className="empty-state" aria-labelledby="orders-empty">
          <h2 id="orders-empty">No orders yet</h2>
          <p className="muted">Book a delivery and it will show here with its status.</p>
          <ButtonLink href="/member/bookings/new">Book a delivery</ButtonLink>
        </section>
      ) : (
        <div className="stack">
          <div className="segmented" role="group" aria-label="Filter orders">
            {ORDER_VIEWS.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                aria-pressed={view === value}
                onClick={() => go({ view: value })}
              >
                {label}
              </button>
            ))}
          </div>

          {search && total !== undefined && (
            <p className="result-line" role="status">
              {total} {total === 1 ? "order matches" : "orders match"} “{search}”
              <Button variant="text" small onClick={() => go({ search: "", page: 1 })}>
                Clear search
              </Button>
            </p>
          )}

          {query.isPending && (
            <div className="stack" role="status" aria-label="Loading orders">
              {[0, 1, 2, 3, 4].map((row) => (
                <span key={row} className="skeleton skeleton-row" />
              ))}
            </div>
          )}

          {query.isError && !items && (
            <Notice tone="danger" title="Your orders could not be loaded">
              <p>{query.error.message}</p>
              <div className="button-row">
                <Button variant="secondary" small onClick={() => query.refetch()}>
                  Try again
                </Button>
              </div>
            </Notice>
          )}

          {items && items.length === 0 && filtering && (
            <section className="empty-state" aria-labelledby="orders-none-found">
              <h2 id="orders-none-found">{search ? "No orders found" : emptyView[view]}</h2>
              {search && <p className="muted">{SEARCH_EMPTY}</p>}
              {search ? (
                <Button variant="secondary" onClick={() => go({ search: "", page: 1 })}>
                  Clear search
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => go({ view: "all" })}>
                  Show all orders
                </Button>
              )}
            </section>
          )}

          {items && items.length > 0 && (
            <>
              <OrderTable orders={items} />
              <ul className="card-list orders-cards">
                {items.map((order) => (
                  <li key={order.id}>
                    <OrderCard order={order} fact={orderFact(order)} headingLevel={2} />
                  </li>
                ))}
              </ul>
              {pages > 1 && (
                <nav className="pager" aria-label="Order pages">
                  <p>
                    Page {page} of {pages}
                  </p>
                  <div className="button-row">
                    <Button
                      variant="secondary"
                      disabled={page <= 1}
                      onClick={() => go({ page: page - 1 })}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={page >= pages}
                      onClick={() => go({ page: page + 1 })}
                    >
                      Next
                    </Button>
                  </div>
                </nav>
              )}
            </>
          )}

          {filterIsPartial && (
            <p className="muted">
              This list covers your {RECENT_ORDER_LIMIT} most recent orders. Search by reference to
              find older ones.
            </p>
          )}
          {query.isError && items && (
            <p className="status-line" role="status">
              Couldn&apos;t update. Trying again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
