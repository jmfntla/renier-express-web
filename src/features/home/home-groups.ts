// Home's three groups (orders-and-booking.md §2.1, ui-structure.md reconciled
// decisions): Needs your attention, Ongoing and Recent. An order appears in at
// most one group. Rating prompts are not in the attention group: the list does
// not say whether an order can be rated.
import { estimatedArrival, isClosedOrder } from "@/lib/api/order-rules";
import { isSameDayWaiting, type OrderListItem } from "@/lib/api/order-facts";

export const ATTENTION_LIMIT = 5;
export const ONGOING_LIMIT = 5;
export const RECENT_LIMIT = 3;

/** 1 failed attempt, 2 out for delivery, 3 same-day waiting, 4 out for pickup. */
export function attentionRank(order: OrderListItem, now = Date.now()) {
  switch (order.currentStatus) {
    case "failed_attempt":
      return 1;
    case "out_for_delivery":
      return 2;
    case "out_for_pickup":
      return 4;
    case "order_placed":
      return isSameDayWaiting(order, now) ? 3 : undefined;
    default:
      return undefined;
  }
}

function arrivalTime(order: OrderListItem) {
  if (order.estimatedDeliveryMinutes == null || !order.etaComputedAt) return Infinity;
  const computed = Date.parse(order.etaComputedAt);
  if (!Number.isFinite(computed)) return Infinity;
  return computed + order.estimatedDeliveryMinutes * 60_000;
}

function sortKey(order: OrderListItem, rank: number) {
  switch (rank) {
    case 1:
      return Date.parse(order.preferredDeliveryDate);
    case 2:
      return arrivalTime(order);
    case 3:
      return Date.parse(order.intradayExpiresAt ?? "");
    default:
      return Date.parse(order.preferredPickupDate);
  }
}

function finishedAt(order: OrderListItem) {
  return Date.parse(order.updatedAt ?? order.createdAt) || 0;
}

export type HomeGroups = {
  /** The out-for-delivery order that leads Home on the live map, if any. */
  lead?: OrderListItem;
  /** Attention items other than the lead, ranked. */
  attention: OrderListItem[];
  /** Attention items beyond the limit. */
  moreAttention: number;
  ongoing: OrderListItem[];
  ongoingTotal: number;
  recent: OrderListItem[];
  attentionTotal: number;
};

export function groupHomeOrders(items: OrderListItem[], now = Date.now()): HomeGroups {
  const ranked = items
    .map((order) => ({ order, rank: attentionRank(order, now) }))
    .filter((entry): entry is { order: OrderListItem; rank: number } => entry.rank !== undefined)
    .sort((a, b) => a.rank - b.rank || sortKey(a.order, a.rank) - sortKey(b.order, b.rank));
  const attentionAll = ranked.map((entry) => entry.order);
  const lead = attentionAll.find((order) => order.currentStatus === "out_for_delivery");
  const shown = attentionAll.slice(0, ATTENTION_LIMIT);
  const attentionIds = new Set(attentionAll.map((order) => order.id));
  const ongoingAll = items
    .filter((order) => !isClosedOrder(order.currentStatus) && !attentionIds.has(order.id))
    .sort(
      (a, b) =>
        Date.parse(a.preferredDeliveryDate) - Date.parse(b.preferredDeliveryDate) ||
        Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  const recent = items
    .filter((order) => isClosedOrder(order.currentStatus))
    .sort((a, b) => finishedAt(b) - finishedAt(a))
    .slice(0, RECENT_LIMIT);
  return {
    lead,
    attention: shown.filter((order) => order !== lead),
    moreAttention: Math.max(0, attentionAll.length - ATTENTION_LIMIT),
    attentionTotal: attentionAll.length,
    ongoing: ongoingAll.slice(0, ONGOING_LIMIT),
    ongoingTotal: ongoingAll.length,
    recent,
  };
}

/** Whether the lead's estimate has passed (the card then says "Running late"). */
export function isLate(order: OrderListItem, now = Date.now()) {
  return Boolean(estimatedArrival(order, now)?.passed);
}
