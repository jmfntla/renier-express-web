"use client";
import { OnboardingPrompt } from "@/features/auth/member-onboarding";
import Link from "next/link";
import { OrderTable } from "@/components/orders/order-table";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { MemberOrderSummary } from "@/lib/server/customer-policy";
import type { OrderPage } from "./orders-list";
import { FormMessage } from "@/components/ui/form-controls";
import { philippineGreeting } from "@/lib/api/order-actions";

export function MemberDashboard({ queryV1 = false }: { queryV1?: boolean }) {
  const member = useMember();
  const router = useRouter();
  const [search, setSearch] = useState("");
  useEffect(() => {
    const term = search.trim();
    if (!term) return;
    const timeout = window.setTimeout(
      () => router.push(`/member/orders?search=${encodeURIComponent(term)}`),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [router, search]);
  const summary = useQuery({
    queryKey: [member.id, "order-summary"],
    queryFn: ({ signal }) => api<MemberOrderSummary>("/api/customer/bookings/summary", { signal }),
    enabled: queryV1,
    refetchInterval: 60000,
  });
  return (
    <>
      <div className="page-heading dashboard-heading">
        <div>
          <p className="muted dashboard-greeting">
            {philippineGreeting()}, {member.fullName.split(" ")[0]}
          </p>
          <h1>Delivery overview</h1>
        </div>
        <Link className="button" href="/member/bookings/new">
          <span aria-hidden="true">＋</span>Book a delivery
        </Link>
      </div>
      <OnboardingPrompt />
      <div className="search-form dashboard-search" role="search">
        <label htmlFor="dashboard-search">Find an order</label>
        <input
          id="dashboard-search"
          type="search"
          maxLength={200}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Reference, recipient or address"
        />
      </div>
      {queryV1 && summary.isPending && <p role="status">Loading order totals...</p>}
      {queryV1 && summary.error && (
        <FormMessage>
          Order totals could not be refreshed.{" "}
          <button className="text-button" onClick={() => summary.refetch()}>
            Try again
          </button>
        </FormMessage>
      )}
      {queryV1 && summary.data && (
        <>
          <div className="summary-grid">
            {(
              [
                ["Total orders", summary.data.total, "all"],
                ["Active", summary.data.active, "active"],
                ["Delivered", summary.data.completed, "delivered"],
                ["Cancelled", summary.data.cancelled, "cancelled"],
              ] as const
            ).map(([label, count, view]) => (
              <Link key={view} className="card summary-card" href={`/member/orders?view=${view}`}>
                <span>{label}</span>
                <strong>{count}</strong>
              </Link>
            ))}
          </div>
          <div className="result-summary">
            <span>
              {summary.data.needsAttention} failed attempts · {summary.data.returnedToSender}{" "}
              returned to sender
            </span>
            <button
              className="text-button"
              disabled={summary.isFetching}
              onClick={() => summary.refetch()}
            >
              Refresh totals
            </button>
          </div>
        </>
      )}
      {queryV1 && <OrderPreview view="active" title="Ongoing orders" queryV1 />}
      <OrderPreview view="all" title="Recent orders" queryV1={queryV1} />
    </>
  );
}

function OrderPreview({
  view,
  title,
  queryV1,
}: {
  view: "active" | "all";
  title: string;
  queryV1: boolean;
}) {
  const member = useMember();
  const query = useQuery({
    queryKey: [member.id, "orders", "preview", view, queryV1],
    queryFn: ({ signal }) =>
      api<OrderPage>(`/api/customer/bookings?limit=5&offset=0${queryV1 ? `&view=${view}` : ""}`, {
        signal,
      }),
    refetchInterval: 60000,
  });
  return (
    <section className="section-gap activity-panel" aria-label={title}>
      <div className="page-heading">
        <h2>{title}</h2>
        <Link
          className="text-link"
          href={queryV1 ? `/member/orders?view=${view}` : "/member/orders"}
        >
          View all orders
        </Link>
      </div>
      {query.isPending && <p role="status">Loading orders...</p>}
      {query.error && (
        <FormMessage>
          Orders could not be refreshed.{" "}
          <button className="text-button" onClick={() => query.refetch()}>
            Try again
          </button>
        </FormMessage>
      )}
      {query.data &&
        (query.data.items.length ? (
          <OrderTable orders={query.data.items} label={title} />
        ) : (
          <div className="activity-empty">
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden="true"
            >
              <path d="m3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4M12 11v10M7.5 5 17 9.5" />
            </svg>
            <h3>{view === "active" ? "No ongoing orders" : "No orders yet"}</h3>
            <p className="muted">
              {view === "active"
                ? "Orders in progress will appear here."
                : "Book your first delivery to track its progress here."}
            </p>
          </div>
        ))}
    </section>
  );
}
