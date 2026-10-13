import { z } from "zod";
import {
  ratingInput,
  ratingResult,
  rescheduleInput,
  cancelledResult,
} from "@/lib/api/order-actions";
import { proofSchema, trackingSchema } from "@/lib/api/order-evidence";
import {
  intradayBookingInput,
  intradayCreated,
  addressInput,
  savedAddress,
  shippingSettings,
  capacitySchema,
  dateOnly,
  scheduledBookingInput,
  bookingCreated,
} from "@/lib/api/shipping";
import {
  profileInputSchema,
  changeEmailSchema,
  changePasswordSchema,
  profileSchema,
  passwordResultSchema,
} from "@/lib/api/contracts";

const notice = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  isRead: z.boolean(),
  createdAt: z.string(),
  data: z.object({ orderId: z.string().optional(), type: z.string().optional() }).nullish(),
});
const order = z.object({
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
export type OrderSummary = z.infer<typeof order>;
export const orderDetail = order.extend({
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
export type Notice = z.infer<typeof notice>;
const channels = z.object({ inApp: z.boolean(), push: z.boolean() });
export const preferences = z.object({
  booking: channels,
  delivery: channels,
  account: channels,
  marketing: channels,
});
const channelPatch = channels
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Choose a notification setting.");
export const preferencesPatch = z
  .object({
    booking: channelPatch.optional(),
    delivery: channelPatch.optional(),
    account: channelPatch.optional(),
    marketing: channelPatch.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Choose a notification setting.");
export type Preferences = z.infer<typeof preferences>;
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
export type Rule = {
  path: string;
  intraday?: boolean;
  queryV1?: boolean;
  pending?: boolean;
  input?: z.ZodType;
  output: z.ZodType;
  password?: boolean;
  query?: "page" | "notifications";
};
export function customerRule(method: string, segments: string[]): Rule | undefined {
  if (segments.some((v) => !/^[A-Za-z0-9_-]+$/.test(v))) return;
  const path = segments.join("/");
  if (path === "addresses" && method === "GET")
    return { path: "/addresses", output: z.array(savedAddress) };
  if (path === "addresses" && method === "POST")
    return { path: "/addresses", input: addressInput, output: savedAddress };
  if (segments.length === 2 && segments[0] === "addresses" && method === "PATCH")
    return { path: `/${path}`, input: addressInput, output: savedAddress };
  if (segments.length === 2 && segments[0] === "addresses" && method === "DELETE")
    return { path: `/${path}`, output: z.object({ deleted: z.literal(true) }) };
  if (path === "settings" && method === "GET")
    return { path: "/settings", output: shippingSettings };
  if (
    segments.length === 3 &&
    segments[0] === "ai" &&
    segments[1] === "capacity" &&
    dateOnly.safeParse(segments[2]).success &&
    method === "GET"
  )
    return { path: `/${path}`, output: capacitySchema };
  if (path === "bookings/intraday" && method === "POST")
    return {
      path: "/bookings/intraday",
      intraday: true,
      input: intradayBookingInput,
      output: intradayCreated,
    };
  if (path === "bookings" && method === "POST")
    return { path: "/bookings", input: scheduledBookingInput, output: bookingCreated };
  if (segments.length === 3 && segments[0] === "bookings") {
    if (segments[2] === "tracking" && method === "GET")
      return { path: `/${path}`, output: trackingSchema };
    if (segments[2] === "cancel" && method === "PATCH")
      return { path: `/${path}`, input: z.object({}).strict(), output: cancelledResult };
    if (segments[2] === "reschedule" && method === "PATCH")
      return { path: `/${path}`, input: rescheduleInput, output: orderDetail };
    if (segments[2] === "rating" && method === "POST")
      return { path: `/${path}`, input: ratingInput, output: ratingResult };
  }
  if (path === "bookings/summary" && method === "GET")
    return { path: "/bookings/summary", output: memberOrderSummary, queryV1: true };
  if (path === "notifications/unread-count" && method === "GET")
    return {
      path: "/notifications/unread-count",
      output: z.object({ unreadCount: count }),
      queryV1: true,
    };
  if (segments.length === 2 && segments[0] === "bookings" && method === "GET")
    return { path: `/${path}`, output: orderDetail };
  if (path === "me/profile" && method === "PATCH")
    return { path: "/me/profile", pending: true, input: profileInputSchema, output: profileSchema };
  if (path === "me/change-email" && method === "POST")
    return {
      path: "/me/change-email",
      pending: true,
      input: changeEmailSchema,
      output: z.object({ message: z.string() }),
    };
  if (path === "me/change-password" && method === "POST")
    return {
      path: "/me/change-password",
      pending: true,
      input: changePasswordSchema,
      output: passwordResultSchema,
      password: true,
    };
  if (path === "me/notification-preferences" && ["GET", "PATCH"].includes(method))
    return {
      path: "/me/notification-preferences",
      output: preferences,
      input: method === "PATCH" ? preferencesPatch : undefined,
    };
  if (path === "bookings" && method === "GET")
    return {
      path: "/bookings",
      output: z.object({
        items: z.array(order),
        total: z.number(),
        limit: z.number(),
        offset: z.number(),
        hasMore: z.boolean(),
      }),
      query: "page",
    };
  if (path === "notifications" && method === "GET")
    return { path: "/notifications", output: z.array(notice), query: "notifications" };
  if (path === "notifications" && method === "DELETE")
    return { path: "/notifications", output: z.number() };
  if (path === "notifications/read/all" && method === "PATCH")
    return { path: "/notifications/read/all", output: z.number() };
  if (
    segments.length === 3 &&
    segments[0] === "notifications" &&
    segments[2] === "read" &&
    method === "PATCH"
  )
    return { path: `/${path}`, output: notice };
  if (segments.length === 2 && segments[0] === "notifications" && method === "DELETE")
    return { path: `/${path}`, output: z.boolean() };
}
export function validatedQuery(rule: Rule, query: URLSearchParams) {
  const values = Object.fromEntries(query);
  if ([...query.keys()].length !== Object.keys(values).length)
    throw new Error("Duplicate query parameters.");
  const integer = (max: number, min: number) =>
    z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max)).optional();
  const schema = rule.query
    ? z
        .object({
          limit: integer(200, 1),
          offset: integer(1000000, 0),
          ...(rule.query === "page"
            ? {
                search: z.string().trim().max(200).optional(),
                view: z.enum(["all", "active", "delivered", "cancelled"]).optional(),
              }
            : {}),
        })
        .strict()
    : z.object({}).strict();
  const parsed = schema.parse(values);
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(parsed))
    if (value !== undefined) result.set(key, String(value));
  return result.size ? `?${result}` : "";
}
