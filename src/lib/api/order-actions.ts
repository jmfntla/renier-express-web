import * as z from "zod";
import { personName, philippineMobile } from "./input-rules";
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
// RescheduleBookingDto: newDate alone (legacy, delivery date) or pickupDate and/or deliveryDate.
export const rescheduleInput = z
  .object({
    newDate: dateOnly.optional(),
    pickupDate: dateOnly.optional(),
    deliveryDate: dateOnly.optional(),
  })
  .strict()
  .refine(
    (value) => {
      const legacy = value.newDate !== undefined;
      const legs = value.pickupDate !== undefined || value.deliveryDate !== undefined;
      return legacy !== legs;
    },
    { message: "Choose a new pickup or delivery date." },
  );
// UpdateBookingContactsDto: at least one field; each leg is refused once it is locked.
export const contactsInput = z
  .object({
    pickupContactName: personName.optional(),
    pickupContactNumber: philippineMobile.optional(),
    deliveryContactName: personName.optional(),
    deliveryContactNumber: philippineMobile.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Change a contact first." });
export const cancelledResult = z.object({ id: z.string(), currentStatus: z.literal("cancelled") });
// The website follows published Terms (owner decision 2026-10-29), stricter than the backend allowing batched and assigned.
export const canCancel = (status: string) => ["order_placed", "confirmed"].includes(status);
export const cancelClosedByBatch = (status: string) => ["batched", "assigned"].includes(status);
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
