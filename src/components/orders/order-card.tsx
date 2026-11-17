import Link from "next/link";
import type { ReactNode } from "react";
import { StatusChip } from "@/components/ui/status-chip";
import type { OrderListItem } from "@/lib/api/order-facts";

export function orderHref(order: Pick<OrderListItem, "id">, query = "") {
  return `/member/bookings/${encodeURIComponent(order.id)}${query}`;
}

/** Where the order is going, or where the rider is collecting it. */
export function orderPlace(order: OrderListItem) {
  if (order.currentStatus === "out_for_pickup") return `Pickup at ${order.pickupAddress}`;
  return order.dropoffAddress;
}

/**
 * One order as a card, composed like the app's order cards
 * (member_orders_screen.dart _OrderHistoryCard): the reference code in full
 * with the status pill, then the recipient, the fact that matters now and the
 * address. The recipient's name is the card's one link; an optional action is
 * a separate control beside it.
 */
export function OrderCard({
  order,
  fact,
  strongFact = false,
  action,
  headingLevel = 3,
}: {
  order: OrderListItem;
  fact: string;
  strongFact?: boolean;
  action?: ReactNode;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="order-card">
      <div className="order-card-top">
        <p className="order-card-ref">{order.referenceCode}</p>
        <StatusChip status={order.currentStatus} />
      </div>
      <Heading className="order-card-title" title={order.recipientName}>
        <Link className="order-card-link" href={orderHref(order)}>
          {order.recipientName}
        </Link>
      </Heading>
      <div className="order-card-body">
        <div>
          <p className={strongFact ? "order-card-fact strong" : "order-card-fact"}>{fact}</p>
          <p className="order-card-meta">{orderPlace(order)}</p>
        </div>
        {action && <div className="order-card-action">{action}</div>}
      </div>
    </article>
  );
}
