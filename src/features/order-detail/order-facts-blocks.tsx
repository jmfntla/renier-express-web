import type { OrderDetail } from "@/lib/api/bookings";
import { describeParcel } from "@/lib/api/order-rules";
import {
  historyLabel,
  isAfterPickup,
  paymentStatusLabel,
  timeWindowLabel,
} from "@/lib/api/order-status";
import { longDate, mobileNumber, money, timestamp } from "@/lib/format";

/** History, newest first (mobile reverses), with the backend remark when there is one. */
export function OrderHistory({ order }: { order: OrderDetail }) {
  const oldestFirst = [...order.history].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
  const rows = oldestFirst
    .map((event, index) => ({
      event,
      label: historyLabel(event.toStatus, oldestFirst.slice(0, index)),
    }))
    .reverse();
  return (
    <section className="detail-section" aria-labelledby="history-title">
      <h2 id="history-title" className="type-heading-2">
        History
      </h2>
      {rows.length ? (
        <ol className="history">
          {rows.map(({ event, label }) => (
            <li key={event.id}>
              <div>
                <span className="type-small-strong">{label}</span>
                {event.remarks && <p className="muted type-small">{event.remarks}</p>}
              </div>
              <time className="muted type-small" dateTime={event.createdAt}>
                {timestamp(event.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">No updates recorded yet.</p>
      )}
    </section>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Details (orders-and-booking.md §4.7): route, schedule, parcel and payment. */
export function OrderDetailsBlock({
  order,
  compact = false,
}: {
  order: OrderDetail;
  /** The map layout already shows the recipient and address. */
  compact?: boolean;
}) {
  const parcel = describeParcel(order);
  const collecting = order.paymentOnDelivery === true || (order.codAmount ?? 0) > 0;
  const pickedUp = isAfterPickup(order.history) || order.currentStatus === "failed_attempt";
  const sender = [
    order.orderedByName,
    order.orderedByContact && mobileNumber(order.orderedByContact),
  ]
    .filter(Boolean)
    .join(" · ");
  const handling = [...parcel.handling, parcel.notes].filter(Boolean).join(" · ");
  return (
    <section className="detail-section" aria-labelledby="details-title">
      <h2 id="details-title" className="type-heading-2">
        Details
      </h2>
      {!compact && (
        <div className="detail-group">
          <h3 className="type-caption muted">Delivering to</h3>
          <dl className="facts">
            <Row term="Recipient">
              {order.recipientName} · {mobileNumber(order.recipientContact)}
            </Row>
            <Row term="Address">{order.dropoffAddress}</Row>
          </dl>
        </div>
      )}
      <div className="detail-group">
        <h3 className="type-caption muted">Pickup</h3>
        <dl className="facts">
          <Row term="From">{[sender, order.pickupAddress].filter(Boolean).join(" · ")}</Row>
        </dl>
      </div>
      <div className="detail-group">
        <h3 className="type-caption muted">Schedule</h3>
        <dl className="facts">
          <Row term="Pickup">
            {longDate(order.preferredPickupDate)}
            {pickedUp ? " (done)" : ""}
          </Row>
          <Row term="Delivery">
            {longDate(order.preferredDeliveryDate)} · {timeWindowLabel(order.timeWindowPreference)}
          </Row>
        </dl>
      </div>
      <div className="detail-group">
        <h3 className="type-caption muted">Parcel</h3>
        <dl className="facts">
          <Row term="Contents">{order.itemDescription}</Row>
          {parcel.sizeAndWeight && <Row term="Size">{parcel.sizeAndWeight}</Row>}
          {handling && <Row term="Handling">{handling}</Row>}
        </dl>
      </div>
      <div className="detail-group">
        <h3 className="type-caption muted">Payment</h3>
        <dl className="facts">
          {order.deliveryFeeAmount !== undefined && (
            <Row term="Delivery fee">{money(order.deliveryFeeAmount)}</Row>
          )}
          <Row term="Collect">
            {collecting && order.codAmount !== undefined
              ? `${money(order.codAmount)} from the recipient`
              : "Nothing to collect"}
          </Row>
          {order.totalCollectionAmount !== undefined && collecting && (
            <Row term="Recipient pays">{money(order.totalCollectionAmount)}</Row>
          )}
          {order.paymentStatus && (
            <Row term="Payment">{paymentStatusLabel(order.paymentStatus)}</Row>
          )}
        </dl>
      </div>
    </section>
  );
}
