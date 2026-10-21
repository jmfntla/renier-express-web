// Order rules and display helpers without the response schemas, so pages that
// only show orders do not load Zod in the browser (W8 page-speed budgets).
import type { OrderSummary } from "./bookings";
import { clockTime } from "@/lib/format";

// The backend has no status filter or totals endpoint, so the website does what
// the mobile app does: read the member's recent orders and group them here.
// Closed statuses follow mobile closedOrderStatuses and the backend's terminal states.
export const CLOSED_ORDER_STATUSES = ["delivered", "cancelled", "returned_to_sender"] as const;

/** The most orders the backend returns in one page; filters and counts cover this many. */
export const RECENT_ORDER_LIMIT = 200;

export const ORDER_VIEWS = [
  { value: "all", label: "All" },
  { value: "active", label: "Ongoing" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
] as const;
export type OrderView = (typeof ORDER_VIEWS)[number]["value"];

export function isClosedOrder(status: string) {
  return (CLOSED_ORDER_STATUSES as readonly string[]).includes(status);
}

export function orderView(value: string | null): OrderView {
  return ORDER_VIEWS.find((view) => view.value === value)?.value ?? "all";
}

export function matchesOrderView(status: string, view: OrderView) {
  switch (view) {
    case "all":
      return true;
    case "active":
      return !isClosedOrder(status);
    case "delivered":
      return status === "delivered";
    case "cancelled":
      return status === "cancelled";
  }
}

export type ParcelDetails = {
  itemLengthCm?: number | null;
  itemWidthCm?: number | null;
  itemHeightCm?: number | null;
  itemWeightKg?: number | null;
  isFragile?: boolean | null;
  isPerishable?: boolean | null;
  keepUpright?: boolean | null;
  handlingNotes?: string | null;
};

/** Declared parcel details as display text, matching the mobile booking detail. */
export function describeParcel(parcel: ParcelDetails) {
  const number = (value: number) => new Intl.NumberFormat("en-PH").format(value);
  const sides = [parcel.itemLengthCm, parcel.itemWidthCm, parcel.itemHeightCm];
  const size = sides.every((side) => side != null)
    ? `${sides.map((side) => number(side!)).join(" × ")} cm`
    : undefined;
  const weight = parcel.itemWeightKg != null ? `${number(parcel.itemWeightKg)} kg` : undefined;
  const handling = [
    parcel.isFragile && "Fragile",
    parcel.isPerishable && "Perishable",
    parcel.keepUpright && "Keep upright",
  ].filter((label): label is string => Boolean(label));
  const notes = parcel.handlingNotes?.trim() || undefined;
  const sizeAndWeight = [size, weight].filter(Boolean).join(" · ") || undefined;
  return {
    sizeAndWeight,
    handling,
    notes,
    declared: Boolean(sizeAndWeight || handling.length || notes),
  };
}

/** The delivery point, unless it was never placed on a map (stored as 0,0). */
export function dropoffPoint(
  order: Pick<OrderSummary, "dropoffLatitude" | "dropoffLongitude">,
): { lat: number; lng: number } | undefined {
  const lat = order.dropoffLatitude;
  const lng = order.dropoffLongitude;
  if (lat == null || lng == null || (lat === 0 && lng === 0)) return undefined;
  return { lat, lng };
}

/**
 * When a cached delivery estimate expects the parcel to arrive. The backend
 * counts estimatedDeliveryMinutes from etaComputedAt, not from now.
 */
export function estimatedArrival(
  order: Pick<OrderSummary, "estimatedDeliveryMinutes" | "etaComputedAt">,
  now = Date.now(),
) {
  if (order.estimatedDeliveryMinutes == null || !order.etaComputedAt) return undefined;
  const computed = Date.parse(order.etaComputedAt);
  if (!Number.isFinite(computed)) return undefined;
  const arrival = computed + order.estimatedDeliveryMinutes * 60_000;
  return {
    time: clockTime(arrival),
    passed: arrival < now,
  };
}
