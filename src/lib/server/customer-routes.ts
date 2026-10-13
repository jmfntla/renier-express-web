import "server-only";
import { z } from "zod";
import {
  changeEmailResult,
  changeEmailSchema,
  changePasswordSchema,
  confirmEmailResult,
  emailCodeSchema,
  passwordResultSchema,
  profileInputSchema,
  profileSchema,
} from "@/lib/api/contracts";
import { memberOrderSummary, orderDetail, orderPage } from "@/lib/api/bookings";
import { notice, preferences, preferencesPatch, unreadCount } from "@/lib/api/notifications";
import {
  cancelledResult,
  ratingInput,
  ratingResult,
  rescheduleInput,
} from "@/lib/api/order-actions";
import { trackingSchema } from "@/lib/api/order-evidence";
import {
  addressInput,
  bookingCreated,
  capacitySchema,
  dateOnly,
  intradayBookingInput,
  intradayCreated,
  savedAddress,
  scheduledBookingInput,
  shippingSettings,
} from "@/lib/api/shipping";

export type CustomerMethod = "GET" | "POST" | "PATCH" | "DELETE";

/**
 * One backend endpoint that the browser may reach through /api/customer.
 * Anything not listed here is refused before a request leaves the server.
 */
export type CustomerRoute = {
  method: CustomerMethod;
  /** Backend path. `:name` matches one ID-like segment. The browser uses the same path. */
  path: string;
  /** Extra validation for named path segments. */
  params?: Record<string, z.ZodType>;
  /** Request body schema. Routes without one never forward a body. */
  input?: z.ZodType;
  /** Response schema. Unlisted response fields are stripped. */
  output: z.ZodType;
  /** Allowed query parameters. Routes without one reject any query string. */
  query?: "page" | "notifications";
  /** Also available to members whose registration is still pending. */
  pending?: boolean;
  /** The response carries a replacement session token. */
  password?: boolean;
  /** Requires RENIER_API_INTRADAY_V1. */
  intraday?: boolean;
  /** Requires RENIER_API_QUERY_V1. */
  queryV1?: boolean;
};

const addressRoutes: CustomerRoute[] = [
  { method: "GET", path: "/addresses", output: z.array(savedAddress) },
  { method: "POST", path: "/addresses", input: addressInput, output: savedAddress },
  { method: "PATCH", path: "/addresses/:id", input: addressInput, output: savedAddress },
  { method: "DELETE", path: "/addresses/:id", output: z.object({ deleted: z.literal(true) }) },
];

const settingsRoutes: CustomerRoute[] = [
  { method: "GET", path: "/settings", output: shippingSettings },
  {
    method: "GET",
    path: "/ai/capacity/:date",
    params: { date: dateOnly },
    output: capacitySchema,
  },
];

const bookingRoutes: CustomerRoute[] = [
  { method: "GET", path: "/bookings", query: "page", output: orderPage },
  { method: "POST", path: "/bookings", input: scheduledBookingInput, output: bookingCreated },
  {
    method: "POST",
    path: "/bookings/intraday",
    intraday: true,
    input: intradayBookingInput,
    output: intradayCreated,
  },
  { method: "GET", path: "/bookings/summary", queryV1: true, output: memberOrderSummary },
  { method: "GET", path: "/bookings/:id", output: orderDetail },
  { method: "GET", path: "/bookings/:id/tracking", output: trackingSchema },
  {
    method: "PATCH",
    path: "/bookings/:id/cancel",
    input: z.object({}).strict(),
    output: cancelledResult,
  },
  {
    method: "PATCH",
    path: "/bookings/:id/reschedule",
    input: rescheduleInput,
    output: orderDetail,
  },
  { method: "POST", path: "/bookings/:id/rating", input: ratingInput, output: ratingResult },
];

const accountRoutes: CustomerRoute[] = [
  {
    method: "PATCH",
    path: "/me/profile",
    pending: true,
    input: profileInputSchema,
    output: profileSchema,
  },
  // Changing email takes two steps: the backend mails a code to the new
  // address, and the change happens only when that code is confirmed.
  {
    method: "POST",
    path: "/me/change-email",
    pending: true,
    input: changeEmailSchema,
    output: changeEmailResult,
  },
  {
    method: "POST",
    path: "/me/change-email/confirm",
    pending: true,
    input: emailCodeSchema,
    output: confirmEmailResult,
  },
  {
    method: "DELETE",
    path: "/me/change-email",
    pending: true,
    output: z.object({ message: z.string() }),
  },
  {
    method: "POST",
    path: "/me/change-password",
    pending: true,
    password: true,
    input: changePasswordSchema,
    output: passwordResultSchema,
  },
  { method: "POST", path: "/me/onboarding/complete", output: profileSchema },
  { method: "GET", path: "/me/notification-preferences", output: preferences },
  {
    method: "PATCH",
    path: "/me/notification-preferences",
    input: preferencesPatch,
    output: preferences,
  },
];

const notificationRoutes: CustomerRoute[] = [
  { method: "GET", path: "/notifications", query: "notifications", output: z.array(notice) },
  { method: "GET", path: "/notifications/unread-count", queryV1: true, output: unreadCount },
  { method: "PATCH", path: "/notifications/:id/read", output: notice },
  { method: "PATCH", path: "/notifications/read/all", output: z.number() },
  { method: "DELETE", path: "/notifications/:id", output: z.boolean() },
  { method: "DELETE", path: "/notifications", output: z.number() },
];

export const customerRoutes: readonly CustomerRoute[] = [
  ...addressRoutes,
  ...settingsRoutes,
  ...bookingRoutes,
  ...accountRoutes,
  ...notificationRoutes,
];
