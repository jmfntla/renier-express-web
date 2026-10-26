import Link from "next/link";
import type { ReactNode } from "react";
import { StatusChip } from "@/components/ui/status-chip";
import { orderMeta, type OrderListItem } from "@/lib/api/order-facts";

export function orderHref(order: Pick<OrderListItem, "id">, query = "") {
  return `/member/bookings/${encodeURIComponent(order.id)}${query}`;
}

/**
 * One order as a card (orders-and-booking.md §1.3): the recipient's name with
 * the status chip on the same line, the fact that matters now, then the
 * reference and delivery address. The whole card is one link; an optional
 * action is a separate control beside it.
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
        <Heading className="order-card-title" title={order.recipientName}>
          <Link className="order-card-link" href={orderHref(order)}>
            {order.recipientName}
          </Link>
        </Heading>
        <StatusChip status={order.currentStatus} />
      </div>
      <div className="order-card-body">
        <div>
          <p className={strongFact ? "order-card-fact strong" : "order-card-fact"}>{fact}</p>
          <p className="order-card-meta">{orderMeta(order)}</p>
        </div>
        {action && <div className="order-card-action">{action}</div>}
      </div>
    </article>
  );
}
