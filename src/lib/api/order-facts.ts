// The one line that says what matters now about an order, for cards, table
// rows and Home's attention group (orders-and-booking.md §1.1, §2.1).
import type { OrderSummary } from "./bookings";
import { estimatedArrival } from "./order-rules";
import { clockTime, longDate, shortDate, daysFromToday } from "@/lib/format";

/** The list item fields the website reads (the backend list returns full order rows). */
export type OrderListItem = OrderSummary;

export function isSameDayWaiting(
  order: Pick<OrderListItem, "currentStatus" | "intradayExpiresAt">,
  now = Date.now(),
) {
  if (order.currentStatus !== "order_placed" || !order.intradayExpiresAt) return false;
  return Date.parse(order.intradayExpiresAt) > now;
}

/** "Arriving around 10:25 AM", "Running late", or "Out for delivery today". */
export function arrivalFact(order: OrderListItem, now = Date.now()) {
  const arrival = estimatedArrival(order, now);
  if (!arrival) return "Out for delivery today";
  if (arrival.passed) return "Running late";
  return `Arriving around ${arrival.time}`;
}

function finishedOn(order: OrderListItem) {
  return order.updatedAt ?? order.preferredDeliveryDate;
}

function relativeDay(day: string, now: number) {
  const offset = daysFromToday(day, now);
  if (offset === 0) return "today";
  if (offset === 1) return "tomorrow";
  return undefined;
}

/** The fact line for an order card or a table row. */
export function orderFact(order: OrderListItem, now = Date.now()) {
  switch (order.currentStatus) {
    case "out_for_delivery":
      return arrivalFact(order, now);
    case "failed_attempt":
      return "Choose a new delivery date";
    case "out_for_pickup":
      return "Pickup today";
    case "delivered":
      return `Delivered ${shortDate(finishedOn(order), now)}`;
    case "cancelled":
      return `Cancelled ${shortDate(finishedOn(order), now)}`;
    case "returned_to_sender":
      return `Returned ${shortDate(finishedOn(order), now)}`;
    case "order_placed":
      if (isSameDayWaiting(order, now))
        return `Waiting for a rider. Answer by ${clockTime(order.intradayExpiresAt!)}.`;
      break;
  }
  const day = relativeDay(order.preferredDeliveryDate, now);
  if (day) return `Delivery ${day}`;
  return `Delivery ${longDate(order.preferredDeliveryDate, now)}`;
}

/** The longer line an attention card shows (orders-and-booking.md §2.1). */
export function attentionFact(order: OrderListItem, now = Date.now()) {
  switch (order.currentStatus) {
    case "failed_attempt":
      return `Delivery failed on ${shortDate(order.preferredDeliveryDate, now)}. Choose a new date.`;
    case "out_for_pickup":
      return "The rider is on the way. Have the parcel ready.";
    case "out_for_delivery":
      return arrivalFact(order, now);
    default:
      return orderFact(order, now);
  }
}

/** "REF-1042 · 789 EDSA, Quezon City", or the pickup address while it is being collected. */
export function orderMeta(order: OrderListItem) {
  if (order.currentStatus === "out_for_pickup")
    return `${order.referenceCode} · Pickup at ${order.pickupAddress}`;
  return `${order.referenceCode} · ${order.dropoffAddress}`;
}
