import type { OrderDetail } from "@/lib/api/bookings";
import { describeParcel } from "@/lib/api/order-rules";
import {
  historyLabel,
  isAfterPickup,
  paymentStatusLabel,
  timeWindowLabel,
} from "@/lib/api/order-status";
import { longDate, mobileNumber, money, timestamp } from "@/lib/format";
import { contactValues } from "./leg-editing";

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

/**
 * The money lines as the app's summary card shows them: the recipient always
 * owes the flat delivery fee, and cash on delivery adds the item amount on top.
 */
function paymentLines(order: OrderDetail) {
  const collecting = order.paymentOnDelivery === true;
  const total = order.totalCollectionAmount ?? 0;
  const itemAmount = collecting ? (order.codAmount ?? 0) : 0;
  const fee = order.deliveryFeeAmount ?? (total > itemAmount ? total - itemAmount : 0);
  return [
    { term: "Cash on delivery", value: collecting ? "Yes" : "No" },
    { term: "Payment", value: paymentStatusLabel(order.paymentStatus) },
    { term: "Flat delivery fee", value: money(fee) },
    ...(collecting ? [{ term: "Item amount to collect", value: money(itemAmount) }] : []),
    { term: "Recipient total due", value: total > 0 ? money(total) : "None" },
  ];
}

/** The pickup contact: the pickup stop's, else the member who booked. */
function senderOf(order: OrderDetail) {
  const contacts = contactValues(order);
  return {
    name: contacts.pickupContactName.trim(),
    number: contacts.pickupContactNumber.trim(),
  };
}

/**
 * Summary (the app's _SummaryCard): who it is for, who sends it, the two
 * dates, and what the recipient pays.
 */
export function OrderSummary({ order }: { order: OrderDetail }) {
  const pickedUp = isAfterPickup(order.history) || order.currentStatus === "failed_attempt";
  const sender = senderOf(order);
  const dates = [
    {
      term: "Pickup",
      value: `${longDate(order.preferredPickupDate)}${pickedUp ? " (done)" : ""}`,
    },
    { term: "Delivery", value: longDate(order.preferredDeliveryDate) },
    { term: "Time window", value: timeWindowLabel(order.timeWindowPreference) },
  ];
  return (
    <section className="detail-section" aria-labelledby="summary-title">
      <h2 id="summary-title" className="type-heading-2">
        Summary
      </h2>
      <div>
        <p className="summary-recipient">{order.recipientName}</p>
        {sender.name && <p className="muted">Sender: {sender.name}</p>}
      </div>
      <dl className="compact-meta">
        {[...dates, ...paymentLines(order)].map((line) => (
          <div key={line.term}>
            <dt>{line.term}</dt>
            <dd>{line.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * Route info (the app's Route Info card): sender first, then the recipient,
 * the parcel and its handling.
 */
export function RouteInfo({
  order,
  compact = false,
}: {
  order: OrderDetail;
  /** The map layout already shows the recipient and address. */
  compact?: boolean;
}) {
  const parcel = describeParcel(order);
  const sender = senderOf(order);
  const handling = [...parcel.handling, parcel.notes].filter(Boolean).join(" · ");
  return (
    <section className="detail-section" aria-labelledby="route-title">
      <h2 id="route-title" className="type-heading-2">
        Route info
      </h2>
      <dl className="facts route-facts">
        {sender.name && <Row term="Sender">{sender.name}</Row>}
        {sender.number && <Row term="Sender contact">{mobileNumber(sender.number)}</Row>}
        <Row term="Pickup address">{order.pickupAddress}</Row>
        {!compact && <Row term="Recipient">{order.recipientName}</Row>}
        {!compact && order.recipientContact.trim() && (
          <Row term="Recipient contact">{mobileNumber(order.recipientContact)}</Row>
        )}
        {!compact && <Row term="Dropoff address">{order.dropoffAddress}</Row>}
        <Row term="Item description">{order.itemDescription}</Row>
        {parcel.sizeAndWeight && <Row term="Size and weight">{parcel.sizeAndWeight}</Row>}
        {handling && <Row term="Handling">{handling}</Row>}
      </dl>
    </section>
  );
}
