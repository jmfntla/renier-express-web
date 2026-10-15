import * as z from "zod";
import { dateOnly } from "./shipping";

export const ratingInput = z
  .object({ stars: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() })
  .strict();
export const ratingResult = z.object({
  id: z.string(),
  orderId: z.string(),
  stars: z.number().int().min(1).max(5),
  comment: z.string().nullish(),
  createdAt: z.string(),
});
export const rescheduleInput = z.object({ newDate: dateOnly }).strict();
export const cancelledResult = z.object({ id: z.string(), currentStatus: z.literal("cancelled") });
export const canCancel = (status: string) =>
  ["order_placed", "confirmed", "batched", "assigned"].includes(status);
export const canReschedule = (status: string) =>
  ["confirmed", "batched", "assigned", "failed_attempt"].includes(status);
export const philippineToday = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const projectedPickupDate = (
  status: string,
  pickupDate: string,
  deliveryDate: string,
  today = philippineToday(),
) => {
  const pickup = pickupDate.slice(0, 10);
  if (
    [
      "picked_up",
      "in_transit",
      "arrived_at_hub",
      "out_for_delivery",
      "delivered",
      "failed_attempt",
      "returned_to_sender",
    ].includes(status)
  )
    return pickup;
  return [pickup, today, deliveryDate].sort()[1];
};
export const philippineGreeting = (date = new Date()) => {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date),
  );
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
};

// Same grouping as mobile/lib/utils/status_palette.dart.
const statusTones: Record<string, string> = {
  delivered: "status-success",
  confirmed: "status-confirmed",
  order_placed: "status-pending",
  failed_attempt: "status-warning",
  rescheduled: "status-warning",
  returned_to_sender: "status-error",
  cancelled: "status-neutral",
};
/** CSS class for an order status. Statuses on the way default to in progress. */
export const orderStatusTone = (status: string) => statusTones[status] ?? "status-progress";
