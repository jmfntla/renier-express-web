"use client";
import { matchesOrderView, RECENT_ORDER_LIMIT, type OrderView } from "@/lib/api/order-rules";
import { useRecentOrders } from "@/features/bookings/recent-orders";
import { Button } from "@/components/ui/button";

const STATS: { view: OrderView; label: string }[] = [
  { view: "active", label: "Ongoing" },
  { view: "delivered", label: "Delivered" },
  { view: "cancelled", label: "Cancelled" },
];

/**
 * Three plain numbers, as mobile's profile shows (member_profile_screen.dart).
 * Counted from the most recent orders; they are not links, the Orders page
 * has the filters.
 */
export function OrderStats() {
  const orders = useRecentOrders();
  return (
    <section className="card profile-card" aria-labelledby="stats-title">
      <h2 id="stats-title" className="type-heading-2">
        Your orders
      </h2>
      {orders.isPending && (
        <div className="profile-stats" role="status" aria-label="Loading your orders">
          {STATS.map((stat) => (
            <span key={stat.view} className="skeleton profile-stat-skeleton" />
          ))}
        </div>
      )}
      {orders.isError && (
        <div className="notice notice-danger" role="alert">
          <p>{orders.error.message}</p>
          <Button variant="secondary" small onClick={() => orders.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {orders.data && (
        <>
          <dl className="profile-stats">
            {STATS.map((stat) => (
              <div key={stat.view} className="profile-stat">
                <dt>{stat.label}</dt>
                <dd>
                  {
                    orders.data.items.filter((order) =>
                      matchesOrderView(order.currentStatus, stat.view),
                    ).length
                  }
                </dd>
              </div>
            ))}
          </dl>
          {orders.data.hasMore && (
            <p className="muted type-small">
              Counted from your {RECENT_ORDER_LIMIT} most recent orders.
            </p>
          )}
        </>
      )}
    </section>
  );
}
