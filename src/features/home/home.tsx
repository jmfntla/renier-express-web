"use client";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { OrderCard, orderHref } from "@/components/orders/order-card";
import { useMember } from "@/features/auth/member-session";
import { useRecentOrders } from "@/features/bookings/recent-orders";
import { EmailReminder } from "@/features/profile/email-reminder";
import { RECENT_ORDER_LIMIT } from "@/lib/api/order-rules";
import { attentionFact, orderFact, type OrderListItem } from "@/lib/api/order-facts";
import { groupHomeOrders } from "./home-groups";
import { LiveOrderPanel } from "./live-order-panel";

function attentionAction(order: OrderListItem) {
  if (order.currentStatus === "failed_attempt")
    return (
      <ButtonLink
        variant="secondary"
        href={orderHref(order, "?action=reschedule")}
        aria-label={`Reschedule the delivery to ${order.recipientName}`}
      >
        Reschedule
      </ButtonLink>
    );
  if (order.currentStatus === "out_for_delivery")
    return (
      <ButtonLink
        variant="secondary"
        href={orderHref(order)}
        aria-label={`Track the delivery to ${order.recipientName}`}
      >
        Track
      </ButtonLink>
    );
  return undefined;
}

function summaryLine(attention: number, ongoing: number, partial: boolean) {
  const parts = [];
  if (attention) parts.push(`${attention} need${attention === 1 ? "s" : ""} your attention`);
  if (ongoing) parts.push(`${ongoing}${partial ? "+" : ""} ongoing`);
  return parts.join(" · ");
}

/**
 * Home (orders-and-booking.md §2.1, Figma screens 02, 18 and 20): the order
 * out for delivery on the live map, then what needs attention, what is
 * ongoing and what finished recently. Search is in the navbar.
 */
export function Home() {
  const member = useMember();
  const orders = useRecentOrders();
  const data = orders.data;
  const groups = data ? groupHomeOrders(data.items) : undefined;
  const empty = data?.total === 0;
  const partial = Boolean(data && data.total > RECENT_ORDER_LIMIT);

  return (
    <div className="page home">
      <EmailReminder compact />
      <div className="page-head">
        <div>
          <h1>Your deliveries</h1>
          {/* The line keeps its space while orders load, so the button below it does not move. */}
          {!empty && (
            <p className="muted">
              {groups
                ? summaryLine(groups.attentionTotal, groups.ongoingTotal, partial) ||
                  "No deliveries in progress."
                : "\u00a0"}
            </p>
          )}
        </div>
        {!empty && <ButtonLink href="/member/bookings/new">Book a delivery</ButtonLink>}
      </div>

      {orders.isPending && (
        <div className="stack" aria-label="Loading your orders" role="status">
          <span className="skeleton" />
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      )}

      {orders.isError && !data && (
        <Notice tone="danger" title="Your orders could not be loaded">
          <p>{orders.error.message}</p>
          <div className="button-row">
            <Button variant="secondary" small onClick={() => orders.refetch()}>
              Try again
            </Button>
          </div>
        </Notice>
      )}
      {orders.isError && data && (
        <p className="status-line" role="status">
          Couldn&apos;t update. Trying again.
        </p>
      )}

      {empty && (
        <section className="empty-state" aria-labelledby="home-empty-title">
          <h2 id="home-empty-title">Book your first delivery</h2>
          <p className="muted">Your orders and their status will show here.</p>
          <ButtonLink href="/member/bookings/new">Book a delivery</ButtonLink>
          {member.onboardingCompletedAt === null && (
            <Link className="text-link" href="/member/onboarding">
              How booking works
            </Link>
          )}
        </section>
      )}

      {groups && !empty && (
        <div className="stack-lg">
          {groups.lead && <LiveOrderPanel order={groups.lead} />}
          {groups.attention.length > 0 && (
            <section className="section" aria-labelledby="home-attention">
              <h2 id="home-attention">
                {groups.lead ? "Also needs your attention" : "Needs your attention"}
              </h2>
              <ul className="card-list">
                {groups.attention.map((order) => (
                  <li key={order.id}>
                    <OrderCard
                      order={order}
                      fact={attentionFact(order)}
                      strongFact
                      action={attentionAction(order)}
                    />
                  </li>
                ))}
              </ul>
              {groups.moreAttention > 0 && (
                <Link className="text-link" href="/member/orders?view=active">
                  {groups.moreAttention} more need attention
                </Link>
              )}
            </section>
          )}
          {groups.ongoing.length > 0 && (
            <section className="section" aria-labelledby="home-ongoing">
              <h2 id="home-ongoing">Ongoing</h2>
              <ul className="card-grid">
                {groups.ongoing.map((order) => (
                  <li key={order.id}>
                    <OrderCard order={order} fact={orderFact(order)} />
                  </li>
                ))}
              </ul>
              {groups.ongoingTotal > groups.ongoing.length && (
                <Link className="text-link" href="/member/orders?view=active">
                  View ongoing orders ({groups.ongoingTotal}
                  {partial ? "+" : ""})
                </Link>
              )}
            </section>
          )}
          {groups.recent.length > 0 && (
            <section className="section" aria-labelledby="home-recent">
              <h2 id="home-recent">Recent</h2>
              <ul className="card-list">
                {groups.recent.map((order) => (
                  <li key={order.id}>
                    <OrderCard order={order} fact={orderFact(order)} />
                  </li>
                ))}
              </ul>
              <Link className="text-link view-all" href="/member/orders">
                View all orders
              </Link>
            </section>
          )}
          {partial && (
            <p className="muted">
              Home shows your {RECENT_ORDER_LIMIT} most recent orders. Search to find older ones.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
