import { z } from "zod";
import { ratingResult } from "@/lib/api/order-actions";
import { proofSchema } from "@/lib/api/order-evidence";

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
  failedAttemptCount: z.number().int().nonnegative().optional(),
  estimatedDeliveryMinutes: z.number().nonnegative().nullish(),
  etaSource: z.string().nullish(),
  etaComputedAt: z.string().nullish(),
  recipientContact: z.string(),
  itemDescription: z.string(),
  timeWindowPreference: z.string().nullish(),
  paymentOnDelivery: z.boolean().optional(),
  codAmount: z.number().optional(),
  deliveryFeeAmount: z.number().optional(),
  totalCollectionAmount: z.number().optional(),
  paymentStatus: z.string().optional(),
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

const count = z.number().int().nonnegative();
export const memberOrderSummary = z.object({
  total: count,
  active: count,
  completed: count,
  cancelled: count,
  returnedToSender: count,
  needsAttention: count,
});
export type MemberOrderSummary = z.infer<typeof memberOrderSummary>;
