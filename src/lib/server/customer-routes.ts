import "server-only";
import * as z from "zod";
import {
  changeEmailResult,
  changeEmailSchema,
  changePasswordSchema,
  confirmEmailResult,
  emailCodeSchema,
  verifyEmailResult,
  passwordResultSchema,
  profileInputSchema,
  profileSchema,
} from "@/lib/api/contracts";
import {
  acceptTermsInput,
  dataExport,
  deletionRequest,
  deletionRequestInput,
} from "@/lib/api/account-lifecycle";
import { orderDetail, orderPage } from "@/lib/api/bookings";
import { notice, preferences, preferencesPatch } from "@/lib/api/notifications";
import {
  cancelledResult,
  contactsInput,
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
  /** Shared account endpoint also available after registration rejection. */
  rejected?: boolean;
  /** The response carries a replacement session token. */
  password?: boolean;
  /** Requires RENIER_API_INTRADAY_V1. */
  intraday?: boolean;
  /**
   * Shown instead of the generic message when the backend fails (5xx). The
   * backend hides its own 5xx messages, such as a code email that could not be sent.
   */
  unavailableMessage?: string;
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
  // Each leg locks on its own (booking-edit-rules.ts); orderDetail.editability says which.
  {
    method: "PATCH",
    path: "/bookings/:id/contacts",
    input: contactsInput,
    output: orderDetail,
  },
  { method: "POST", path: "/bookings/:id/rating", input: ratingInput, output: ratingResult },
];

const codeNotSent = "We could not send the code right now. Try again in a few minutes.";

const accountRoutes: CustomerRoute[] = [
  {
    method: "PATCH",
    path: "/me/profile",
    pending: true,
    rejected: true,
    input: profileInputSchema,
    output: profileSchema,
  },
  // Changing email takes two steps: the backend mails a code to the new
  // address, and the change happens only when that code is confirmed.
  {
    method: "POST",
    path: "/me/change-email",
    pending: true,
    rejected: true,
    input: changeEmailSchema,
    output: changeEmailResult,
    unavailableMessage: codeNotSent,
  },
  {
    method: "POST",
    path: "/me/change-email/confirm",
    pending: true,
    rejected: true,
    input: emailCodeSchema,
    output: confirmEmailResult,
  },
  {
    method: "DELETE",
    path: "/me/change-email",
    pending: true,
    rejected: true,
    output: z.object({ message: z.string() }),
  },
  {
    method: "POST",
    path: "/me/change-password",
    pending: true,
    rejected: true,
    password: true,
    input: changePasswordSchema,
    output: passwordResultSchema,
  },
  // Confirming the account email. Not required to sign in or book.
  {
    method: "POST",
    path: "/me/verify-email",
    pending: true,
    rejected: true,
    input: emailCodeSchema,
    output: verifyEmailResult,
  },
  {
    method: "POST",
    path: "/me/resend-verification",
    pending: true,
    rejected: true,
    output: z.object({ message: z.string() }),
    unavailableMessage: codeNotSent,
  },
  { method: "POST", path: "/me/onboarding/complete", output: profileSchema },
  // Mobile lists these as shared routes (app.dart sharedAuthenticatedRoutes),
  // reachable before approval, so pending members get them too.
  {
    method: "POST",
    path: "/me/accept-terms",
    pending: true,
    rejected: true,
    input: acceptTermsInput,
    output: profileSchema,
  },
  { method: "GET", path: "/me/export", pending: true, rejected: true, output: dataExport },
  {
    method: "GET",
    path: "/me/deletion-request",
    pending: true,
    rejected: true,
    output: deletionRequest.nullable(),
  },
  {
    method: "POST",
    path: "/me/deletion-request",
    pending: true,
    rejected: true,
    input: deletionRequestInput,
    output: deletionRequest,
  },
  {
    method: "DELETE",
    path: "/me/deletion-request",
    pending: true,
    rejected: true,
    output: deletionRequest,
  },
  // The backend's AuthGuard has no approval check, and mobile lets pending
  // members reach their preferences (app.dart shared routes).
  {
    method: "GET",
    path: "/me/notification-preferences",
    pending: true,
    rejected: true,
    output: preferences,
  },
  {
    method: "PATCH",
    path: "/me/notification-preferences",
    pending: true,
    rejected: true,
    input: preferencesPatch,
    output: preferences,
  },
];

// Pending members keep the bell: mobile tells them notifications stay
// available while they wait, and the backend allows any signed-in member.
const notificationRoutes: CustomerRoute[] = [
  {
    method: "GET",
    path: "/notifications",
    query: "notifications",
    pending: true,
    output: z.array(notice),
  },
  { method: "PATCH", path: "/notifications/:id/read", pending: true, output: notice },
  { method: "PATCH", path: "/notifications/read/all", pending: true, output: z.number() },
  { method: "DELETE", path: "/notifications/:id", pending: true, output: z.boolean() },
  { method: "DELETE", path: "/notifications", pending: true, output: z.number() },
];

export const customerRoutes: readonly CustomerRoute[] = [
  ...addressRoutes,
  ...settingsRoutes,
  ...bookingRoutes,
  ...accountRoutes,
  ...notificationRoutes,
];
