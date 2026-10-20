import * as z from "zod";
import { ratingResult } from "@/lib/api/order-actions";
import { proofSchema } from "@/lib/api/order-evidence";
import { latitude, longitude } from "@/lib/api/shipping";
import { clockTime } from "@/lib/format";

export const orderSummary = z.object({
  id: z.string(),
  referenceCode: z.string(),
  currentStatus: z.string(),
  recipientName: z.string(),
  pickupAddress: z.string(),
  dropoffAddress: z.string(),
  preferredPickupDate: z.string(),
  preferredDeliveryDate: z.string(),
  createdAt: z.string(),
  // GET /bookings returns full order rows (booking.service.ts listBookingsPage
  // spreads the order), so Home can rank attention items without extra reads.
  // Optional: the OpenAPI document has no response schemas to confirm them.
  updatedAt: z.string().nullish(),
  failedAttemptCount: z.number().int().nonnegative().optional(),
  intradayExpiresAt: z.string().nullish(),
  estimatedDeliveryMinutes: z.number().nonnegative().nullish(),
  etaComputedAt: z.string().nullish(),
  // The stored points of the two addresses; the live map marks the destination.
  pickupLatitude: latitude.nullish(),
  pickupLongitude: longitude.nullish(),
  dropoffLatitude: latitude.nullish(),
  dropoffLongitude: longitude.nullish(),
});
export type OrderSummary = z.infer<typeof orderSummary>;

export const orderPage = z.object({
  items: z.array(orderSummary),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
  hasMore: z.boolean(),
});

export const orderDetail = orderSummary.extend({
  intradayExpiresAt: z.iso.datetime().nullish(),
  canRate: z.boolean().optional(),
  rating: ratingResult.nullish(),
  pickupProof: proofSchema.nullish(),
  pod: proofSchema.nullish(),
  orderedByName: z.string().nullish(),
  orderedByContact: z.string().nullish(),
  etaSource: z.string().nullish(),
  recipientContact: z.string(),
  itemDescription: z.string(),
  timeWindowPreference: z.string().nullish(),
  paymentOnDelivery: z.boolean().optional(),
  codAmount: z.number().optional(),
  deliveryFeeAmount: z.number().optional(),
  totalCollectionAmount: z.number().optional(),
  paymentStatus: z.string().optional(),
  itemLengthCm: z.number().nullish(),
  itemWidthCm: z.number().nullish(),
  itemHeightCm: z.number().nullish(),
  itemWeightKg: z.number().nullish(),
  isFragile: z.boolean().nullish(),
  isPerishable: z.boolean().nullish(),
  keepUpright: z.boolean().nullish(),
  handlingNotes: z.string().nullish(),
  history: z.array(
    z.object({
      id: z.string(),
      toStatus: z.string(),
      remarks: z.string().nullish(),
      createdAt: z.string(),
    }),
  ),
});
export type OrderDetail = z.infer<typeof orderDetail>;

export type OrderPage = z.infer<typeof orderPage>;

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
