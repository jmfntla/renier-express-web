"use client";
import { isClosedOrder, RECENT_ORDER_LIMIT } from "@/lib/api/order-rules";
import { useRecentOrders } from "@/features/bookings/recent-orders";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";

type Stat = { id: string; label: string; icon: IconName; tone: string };

// member_profile_screen.dart: Total Bookings, Completed (delivered) and
// Active (not delivered, cancelled or returned), each with its icon colour.
const STATS: Stat[] = [
  { id: "total", label: "Total bookings", icon: "parcel", tone: "brand" },
  { id: "completed", label: "Completed", icon: "check", tone: "success" },
  { id: "active", label: "Active", icon: "hourglass", tone: "progress" },
];

/**
 * Three plain numbers, as the app's profile shows. The total is the backend's
 * count of every order; Completed and Active group the most recent orders, and
 * say so when older ones are not covered. They are not links: the Orders page
 * has the filters.
 */
export function OrderStats() {
  const orders = useRecentOrders();
  const items = orders.data?.items ?? [];
  const values: Record<string, number> = {
    total: orders.data?.total ?? items.length,
    completed: items.filter((order) => order.currentStatus === "delivered").length,
    active: items.filter((order) => !isClosedOrder(order.currentStatus)).length,
  };
  return (
    <section className="card profile-card" aria-labelledby="stats-title">
      <h2 id="stats-title" className="type-heading-2">
        Your orders
      </h2>
      {orders.isPending && (
        <div
          className="profile-stats profile-stats-loading"
          role="status"
          aria-label="Loading your orders"
        >
          {STATS.map((stat) => (
            <span key={stat.id} className="skeleton profile-stat-skeleton" />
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
              <div key={stat.id} className="profile-stat" data-tone={stat.tone}>
                <dt>{stat.label}</dt>
                <dd>
                  <Icon name={stat.icon} size={18} />
                  {values[stat.id]}
                </dd>
              </div>
            ))}
          </dl>
          {orders.data.hasMore && (
            <p className="muted type-small">
              Completed and Active are counted from your {RECENT_ORDER_LIMIT} most recent orders.
            </p>
          )}
        </>
      )}
    </section>
  );
}
