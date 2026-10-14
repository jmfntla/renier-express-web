"use client";
import { OnboardingPrompt } from "@/features/auth/member-onboarding";
import Link from "next/link";
import { OrderTable } from "@/components/orders/order-table";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { isClosedOrder, type OrderSummary } from "@/lib/api/bookings";
import { FormMessage } from "@/components/ui/form-controls";
import { philippineGreeting } from "@/lib/api/order-actions";
import { useRecentOrders } from "./recent-orders";
import { EmailConfirmationNotice } from "@/features/profile/email-confirmation";

const PREVIEW_SIZE = 5;

export function MemberDashboard() {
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
  const orders = useRecentOrders();
  // As in the mobile app: ongoing orders first, then recently finished ones.
  const items = orders.data?.items ?? [];
  const ongoing = items.filter((order) => !isClosedOrder(order.currentStatus));
  const finished = items.filter((order) => isClosedOrder(order.currentStatus));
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
      <EmailConfirmationNotice />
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
      {orders.isPending && <p role="status">Loading orders...</p>}
      {orders.error && (
        <FormMessage>
          Orders could not be refreshed.{" "}
          <button type="button" className="text-button" onClick={() => orders.refetch()}>
            Try again
          </button>
        </FormMessage>
      )}
      {orders.data &&
        (orders.data.total === 0 ? (
          <section className="section-gap activity-panel" aria-label="Your orders">
            <EmptyActivity
              title="No orders yet"
              text="Book your first delivery to track its progress here."
            />
          </section>
        ) : (
          <>
            <OrderPreview
              title="Ongoing orders"
              count={ongoing.length}
              countIsPartial={orders.data.hasMore}
              orders={ongoing}
              href="/member/orders?view=active"
              emptyTitle="No ongoing orders"
              emptyText="Orders in progress will appear here."
            />
            <OrderPreview
              title="Recent orders"
              orders={finished}
              href="/member/orders"
              emptyTitle="No finished orders yet"
              emptyText="Delivered, cancelled and returned orders will appear here."
            />
          </>
        ))}
    </>
  );
}

function OrderPreview({
  title,
  count,
  countIsPartial = false,
  orders,
  href,
  emptyTitle,
  emptyText,
}: {
  title: string;
  count?: number;
  countIsPartial?: boolean;
  orders: OrderSummary[];
  href: string;
  emptyTitle: string;
  emptyText: string;
}) {
  return (
    <section className="section-gap activity-panel" aria-label={title}>
      <div className="page-heading">
        <h2>
          {title}
          {count !== undefined && ` (${count}${countIsPartial ? "+" : ""})`}
        </h2>
        <Link className="text-link" href={href}>
          View all orders
        </Link>
      </div>
      {orders.length ? (
        <OrderTable orders={orders.slice(0, PREVIEW_SIZE)} label={title} />
      ) : (
        <EmptyActivity title={emptyTitle} text={emptyText} />
      )}
    </section>
  );
}

function EmptyActivity({ title, text }: { title: string; text: string }) {
  return (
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
      <h3>{title}</h3>
      <p className="muted">{text}</p>
    </div>
  );
}
