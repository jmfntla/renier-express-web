// Per-leg editing (renier-express 40835ad, 0533752): the pickup and the
// delivery each lock on their own (booking-edit-rules.ts getLegEditability).
// Pure functions, so every lock reason and payload is covered by unit tests.
import type { LegEditability, OrderDetail } from "@/lib/api/bookings";
import { personName, philippineMobile } from "@/lib/api/input-rules";
import { addDays, longDate } from "@/lib/format";

export type Leg = "pickup" | "delivery";

// A missing editability reads as locked, as on mobile (BookingLegEditability
// defaults to locked), so the website never offers a change the backend has
// not said it accepts.
const unknown: LegEditability = { locked: true, reason: null };

export function legEditability(order: OrderDetail, leg: Leg): LegEditability {
  return order.editability?.[leg] ?? unknown;
}

/** Whether either leg can still be rescheduled or have its contact edited. */
export function canEditBooking(order: OrderDetail) {
  return !legEditability(order, "pickup").locked || !legEditability(order, "delivery").locked;
}

/** Why a leg is locked, in the app's words (BookingLegEditability.lockedMessage). */
export function lockedMessage(editability: LegEditability, leg: Leg) {
  if (!editability.locked) return undefined;
  if (editability.reason === "batched")
    return `A rider is already scheduled for this ${leg}, so it can't be changed.`;
  if (editability.reason === "completed") return `This ${leg} is already done.`;
  return undefined;
}

// Reschedule ------------------------------------------------------------

/** How far ahead a date can be chosen: the app's date picker allows 60 days. */
export const LATEST_DAYS = 60;

export type DateLimits = { earliest: string; latest: string };

/**
 * The app's date picker limits (booking_reschedule_sheet.dart _pickDate):
 * pickup from the earliest bookable pickup date (the server's, never before
 * tomorrow), delivery from today; each up to 60 days later, or the current
 * date when that is later still.
 */
export function rescheduleLimits(
  current: string,
  leg: Leg,
  today: string,
  earliestBookablePickupDate?: string,
): DateLimits {
  const tomorrow = addDays(today, 1);
  const earliest =
    leg === "pickup"
      ? earliestBookablePickupDate && earliestBookablePickupDate > tomorrow
        ? earliestBookablePickupDate
        : tomorrow
      : today;
  const limit = addDays(earliest, LATEST_DAYS);
  return { earliest, latest: current > limit ? current : limit };
}

export type RescheduleDraft = { pickupDate: string; deliveryDate: string };

export const isDateKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The current dates as `yyyy-MM-dd`. */
export function currentDates(order: OrderDetail): RescheduleDraft {
  return {
    pickupDate: order.preferredPickupDate.slice(0, 10),
    deliveryDate: order.preferredDeliveryDate.slice(0, 10),
  };
}

/**
 * The reschedule body: only the legs whose date changed and that are still
 * open (`pickupDate` and/or `deliveryDate`, never the legacy `newDate`).
 */
export function reschedulePayload(order: OrderDetail, draft: RescheduleDraft) {
  const current = currentDates(order);
  const body: { pickupDate?: string; deliveryDate?: string } = {};
  if (!legEditability(order, "pickup").locked && draft.pickupDate !== current.pickupDate)
    body.pickupDate = draft.pickupDate;
  if (!legEditability(order, "delivery").locked && draft.deliveryDate !== current.deliveryDate)
    body.deliveryDate = draft.deliveryDate;
  return body;
}

export type CutoffSettings = {
  earliestBookablePickupDate?: string;
  cutoffTime?: string;
  isPastCutoff?: boolean;
};

/** The problem with a changed date, in the backend's terms (booking.service.ts). */
function dateProblem(
  value: string,
  leg: Leg,
  limits: DateLimits,
  today: string,
  settings: CutoffSettings | undefined,
) {
  if (!isDateKey(value)) return "Enter a date.";
  if (value < limits.earliest) {
    if (leg === "delivery") return "The delivery date can't be in the past.";
    const afterCutoff =
      settings?.isPastCutoff && settings.cutoffTime && limits.earliest > addDays(today, 1);
    return afterCutoff
      ? `Bookings placed after the daily ${settings.cutoffTime} cutoff start on ${longDate(limits.earliest)}. Choose a later pickup date.`
      : "Pickup date must be at least tomorrow.";
  }
  if (value > limits.latest) return `Choose a date up to ${longDate(limits.latest)}.`;
  return undefined;
}

export type RescheduleProblems = { pickup?: string; delivery?: string; order?: string };

/**
 * What stops the reschedule: a changed date outside the app's limits, or a
 * delivery before the pickup ("Delivery must be on or after the pickup date.",
 * as on mobile). An unchanged date is not sent, so it is never checked.
 */
export function rescheduleProblems(
  order: OrderDetail,
  draft: RescheduleDraft,
  today: string,
  settings?: CutoffSettings,
): RescheduleProblems {
  const current = currentDates(order);
  const problems: RescheduleProblems = {};
  for (const leg of ["pickup", "delivery"] as const) {
    const key = leg === "pickup" ? "pickupDate" : "deliveryDate";
    if (draft[key] === current[key] || legEditability(order, leg).locked) continue;
    const limits = rescheduleLimits(current[key], leg, today, settings?.earliestBookablePickupDate);
    problems[leg] = dateProblem(draft[key], leg, limits, today, settings);
  }
  const datesKnown = isDateKey(draft.pickupDate) && isDateKey(draft.deliveryDate);
  if (datesKnown && draft.deliveryDate < draft.pickupDate)
    problems.order = "Delivery must be on or after the pickup date.";
  return problems;
}

// Contacts --------------------------------------------------------------

export type ContactField =
  "pickupContactName" | "pickupContactNumber" | "deliveryContactName" | "deliveryContactNumber";

export type ContactValues = Record<ContactField, string>;

export const contactFields: readonly { field: ContactField; leg: Leg; kind: "name" | "number" }[] =
  [
    { field: "pickupContactName", leg: "pickup", kind: "name" },
    { field: "pickupContactNumber", leg: "pickup", kind: "number" },
    { field: "deliveryContactName", leg: "delivery", kind: "name" },
    { field: "deliveryContactNumber", leg: "delivery", kind: "number" },
  ];

/**
 * The contacts as the app prefills them (booking_contacts_sheet.dart): the
 * stop's contact, else the sender for the pickup and the recipient for the
 * delivery.
 */
export function contactValues(order: OrderDetail): ContactValues {
  return {
    pickupContactName: order.pickupStop?.contactName ?? order.orderedByName ?? "",
    pickupContactNumber: order.pickupStop?.contactNumber ?? order.orderedByContact ?? "",
    deliveryContactName: order.deliveryStop?.contactName ?? order.recipientName,
    deliveryContactNumber: order.deliveryStop?.contactNumber ?? order.recipientContact,
  };
}

function parsed(kind: "name" | "number", value: string) {
  const result = (kind === "name" ? personName : philippineMobile).safeParse(value);
  return result.success
    ? { value: result.data, error: undefined }
    : { value: undefined, error: result.error.issues[0]?.message ?? "Check this field." };
}

/**
 * The contacts body and its field errors: only fields of open legs whose value
 * changed. A value left as it was is neither sent nor checked, so an older
 * saved format never blocks a change to another field (as on mobile).
 */
export function contactChanges(order: OrderDetail, draft: ContactValues) {
  const original = contactValues(order);
  const body: Partial<ContactValues> = {};
  const errors: Partial<Record<ContactField, string>> = {};
  for (const { field, leg, kind } of contactFields) {
    if (legEditability(order, leg).locked) continue;
    const value = draft[field].trim();
    if (value === original[field].trim()) continue;
    const result = parsed(kind, value);
    if (result.error) errors[field] = result.error;
    else if (result.value !== original[field]) body[field] = result.value;
  }
  return { body, errors };
}
