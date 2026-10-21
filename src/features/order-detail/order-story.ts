// What the status block says for each status (orders-and-booking.md §1.1 and
// §4.2, Figma screens 07, 08, 10, 16 and 42). Pure functions, so every status
// is covered by unit tests.
import type { OrderDetail } from "@/lib/api/bookings";
import { estimatedArrival } from "@/lib/api/order-rules";
import { isAfterPickup, statusLabel, timeWindowLabel } from "@/lib/api/order-status";
import { addDays, clockTime, longDate, timestamp, shortDate } from "@/lib/format";

/** A same-day request still waiting for a rider's answer. */
export function sameDayWaiting(order: OrderDetail) {
  return order.currentStatus === "order_placed" && Boolean(order.intradayExpiresAt);
}

/**
 * The outcome of a same-day request, read from the history remarks the
 * backend writes (intraday.service.ts). Matching backend text is fragile; see
 * the PLAN.md finding asking for a machine-readable outcome.
 */
export function sameDayOutcome(order: OrderDetail): "accepted" | "moved" | undefined {
  const remarks = order.history.map((event) => event.remarks ?? "");
  if (remarks.some((remark) => remark.includes("Intra-day insertion accepted"))) return "accepted";
  if (remarks.some((remark) => /Intra-day insertion (declined|timed out)/.test(remark)))
    return "moved";
  return undefined;
}

export function headingFor(order: OrderDetail) {
  if (sameDayWaiting(order)) return "Waiting for a rider";
  return statusLabel(order.currentStatus);
}

function withWindow(order: OrderDetail, now: number) {
  const day = longDate(order.preferredDeliveryDate, now);
  if (!order.timeWindowPreference) return day;
  return `${day}, ${timeWindowLabel(order.timeWindowPreference).toLowerCase()}`;
}

function latest(order: OrderDetail, status: string) {
  const events = order.history.filter((event) => event.toStatus === status);
  return events.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]?.createdAt;
}

/** The sentence under the heading: what is happening and what the member does now. */
export function explanationFor(order: OrderDetail, now = Date.now()) {
  const pickup = longDate(order.preferredPickupDate, now);
  const delivery = longDate(order.preferredDeliveryDate, now);
  const afterPickup = isAfterPickup(order.history);
  switch (order.currentStatus) {
    case "order_placed":
      if (sameDayWaiting(order))
        return `We asked a nearby rider to collect your parcel today from ${order.pickupAddress}.`;
      return `We received your booking. Pickup on ${pickup}. Delivery on ${delivery}.`;
    case "confirmed":
      if (afterPickup) return `Delivery on ${withWindow(order, now)}.`;
      return `Pickup on ${pickup}. Delivery on ${withWindow(order, now)}.`;
    case "batched":
      return afterPickup
        ? `Your parcel is on the delivery route for ${delivery}.`
        : `Your parcel is on the pickup route for ${pickup}.`;
    case "assigned":
      return afterPickup
        ? `A rider is assigned to deliver on ${delivery}.`
        : `A rider is assigned to your pickup on ${pickup}.`;
    case "out_for_pickup":
      return "The rider is on the way to collect your parcel. Have it ready.";
    case "picked_up": {
      const collected = order.pickupProof?.capturedAt ?? latest(order, "picked_up");
      const when = collected ? ` ${timestamp(collected, now)}` : "";
      return `The rider collected your parcel${when}. Delivery on ${delivery}.`;
    }
    case "in_transit":
      return `Your parcel is on the way. Delivery is planned for ${delivery}.`;
    case "arrived_at_hub":
      return `Your parcel is at the hub. Delivery is planned for ${delivery}.`;
    case "out_for_delivery":
      return "";
    case "delivered": {
      const when = order.pod?.capturedAt ?? latest(order, "delivered");
      return when ? `Delivered ${timestamp(when, now)}.` : "Delivered.";
    }
    case "failed_attempt": {
      const attempt =
        (order.failedAttemptCount ?? 0) > 1 ? ` Attempt ${order.failedAttemptCount}.` : "";
      return `The rider couldn't deliver on ${delivery}. Choose a new delivery date.${attempt}`;
    }
    case "rescheduled":
      return `Delivery moved to ${delivery}.`;
    case "returned_to_sender":
      return "The parcel could not be delivered and is being returned to the sender.";
    case "cancelled": {
      const when = latest(order, "cancelled");
      return when
        ? `This booking was cancelled ${timestamp(when, now)}.`
        : "This booking was cancelled.";
    }
    default:
      return "";
  }
}

/** The arrival line for an order out for delivery (status block metric). */
export function arrivalFor(order: OrderDetail, now = Date.now()) {
  const arrival = estimatedArrival(order, now);
  if (!arrival) return { caption: "Out for delivery", value: "Today", late: false };
  if (arrival.passed)
    return {
      caption: `Expected around ${arrival.time}`,
      value: "Running late",
      late: true,
    };
  return { caption: "Arriving around", value: arrival.time, late: false };
}

/** The pickup line in the reschedule dialog (mobile _projectedPickupDate). */
export function pickupLineFor(
  order: OrderDetail,
  newDate: string,
  today: string,
  now = Date.now(),
) {
  const pickup = order.preferredPickupDate.slice(0, 10);
  if (isAfterPickup(order.history) || order.currentStatus === "failed_attempt")
    return "The parcel is already picked up, so only the delivery date changes.";
  const moved = [pickup, today, newDate].sort()[1];
  if (moved === pickup) return `Pickup stays on ${longDate(pickup, now)}.`;
  return `The pickup on ${shortDate(pickup, now)} no longer fits, so it moves to ${shortDate(moved, now)}.`;
}

/** The first date the reschedule dialog suggests: the day after the current one, or tomorrow. */
export function suggestedDate(order: OrderDetail, today: string) {
  const next = addDays(order.preferredDeliveryDate.slice(0, 10), 1);
  const tomorrow = addDays(today, 1);
  return next > tomorrow ? next : tomorrow;
}

export function deadlineText(order: OrderDetail, now = Date.now()) {
  if (!order.intradayExpiresAt) return undefined;
  const deadline = Date.parse(order.intradayExpiresAt);
  if (deadline <= now) return { passed: true, text: "Checking for the rider's answer…" };
  return { passed: false, text: `The rider has until ${clockTime(deadline)} to accept` };
}
