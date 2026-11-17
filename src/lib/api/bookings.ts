import * as z from "zod";
import { ratingResult } from "@/lib/api/order-actions";
import { proofSchema } from "@/lib/api/order-evidence";
import { latitude, longitude } from "@/lib/api/shipping";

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

// booking-edit-rules.ts getLegEditability: why a leg can no longer be rescheduled or have its contact edited.
export const legEditability = z.object({
  locked: z.boolean(),
  reason: z.enum(["closed", "completed", "batched"]).nullable(),
});
export type LegEditability = z.infer<typeof legEditability>;
const stopContact = z.object({
  contactName: z.string().nullish(),
  contactNumber: z.string().nullish(),
  scheduledDate: z.string().nullish(),
});

export const orderDetail = orderSummary.extend({
  editability: z.object({ pickup: legEditability, delivery: legEditability }).optional(),
  pickupStop: stopContact.nullish(),
  deliveryStop: stopContact.nullish(),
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
