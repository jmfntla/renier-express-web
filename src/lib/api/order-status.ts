// One map from backend order status to everything a screen shows
// (docs/ui-structure/orders-and-booking.md §1.1). Labels are the mobile app's
// words (formatStatusLabel in app_models.dart) in sentence case, so a member
// who switches between the app and the website reads the same status. Colour
// roles follow mobile/lib/utils/status_palette.dart. No screen formats a raw
// status itself.

export type StatusRole =
  "pending" | "confirmed" | "progress" | "success" | "warning" | "error" | "neutral";

const labels: Record<string, string> = {
  order_placed: "Order placed",
  confirmed: "Confirmed",
  batched: "Batched",
  assigned: "Assigned",
  out_for_pickup: "Out for pickup",
  picked_up: "Picked up",
  in_transit: "In transit",
  arrived_at_hub: "Arrived at hub",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed_attempt: "Failed attempt",
  rescheduled: "Rescheduled",
  returned_to_sender: "Returned to sender",
  cancelled: "Cancelled",
};

const roles: Record<string, StatusRole> = {
  order_placed: "pending",
  confirmed: "confirmed",
  delivered: "success",
  failed_attempt: "warning",
  rescheduled: "warning",
  returned_to_sender: "error",
  cancelled: "neutral",
};

/** Sentence case for a value the map does not know, as mobile does. */
function sentenceCase(value: string) {
  const words = value.trim().replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function statusLabel(status: string) {
  return labels[status] ?? sentenceCase(status);
}

/** Colour role of a status. Statuses on the way default to in progress. */
export function statusRole(status: string): StatusRole {
  return roles[status] ?? "progress";
}

type HistoryEntry = { toStatus: string; createdAt: string };

/**
 * Whether the parcel was already collected before the latest status, as
 * mobile _resolveHistoryLabel decides: an earlier history entry is picked_up.
 */
export function isAfterPickup(history: readonly HistoryEntry[] | undefined) {
  return Boolean(history?.some((entry) => entry.toStatus === "picked_up"));
}

/**
 * History row label. Batched and assigned name their phase: "Batched (pickup)"
 * or "Batched (delivery)". `earlier` is every entry before this one.
 */
export function historyLabel(status: string, earlier: readonly HistoryEntry[]) {
  const label = statusLabel(status);
  if (status !== "batched" && status !== "assigned") return label;
  return `${label} (${isAfterPickup(earlier) ? "delivery" : "pickup"})`;
}

const timeWindows: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

export function timeWindowLabel(value: string | null | undefined) {
  if (!value) return "Any time";
  return timeWindows[value] ?? sentenceCase(value);
}

export function paymentStatusLabel(value: string | null | undefined) {
  if (!value) return "Not recorded yet";
  return sentenceCase(value);
}
