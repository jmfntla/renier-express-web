// Booking rules that mobile applies (create_booking_screen.dart) and the field
// checks the one-page form shows at each field (orders-and-booking.md §3.2).
import {
  dateOnly,
  locationSchema,
  moneyCentavos,
  withinCoverage,
  type LocationSelection,
  type SavedAddress,
  type ShippingSettings,
} from "@/lib/api/shipping";
import {
  allDimensionsOrNone,
  DIMENSIONS_MESSAGE,
  itemDescription,
  LIMITS,
  notes,
  personName,
  philippineMobile,
} from "@/lib/api/input-rules";
import { isSameLocation, SAME_ADDRESS_MESSAGE } from "@/lib/api/distinct-addresses";
import { addDays, longDate, manilaToday } from "@/lib/format";
import type { BookingDraft } from "@/features/bookings/booking-draft";

export type Service = "scheduled" | "intraday";

/** Mobile lets members pick a pickup up to 90 days ahead (create_booking_screen.dart:262-282). */
export const PICKUP_WINDOW_DAYS = 90;

/** Saved addresses of one leg, in the order the backend returns them (oldest first). */
export function addressesFor(addresses: SavedAddress[], leg: "pickup" | "delivery") {
  return addresses.filter((address) =>
    leg === "pickup" ? address.addressType !== "recipient" : address.addressType === "recipient",
  );
}

/**
 * The pickup address mobile preselects (_applyDefaultSenderAddress): the first
 * saved pickup address whose label contains "default" or "home", otherwise the
 * first one. The Default flag itself is not used (owner decision 3).
 */
export function defaultPickup(addresses: SavedAddress[]) {
  const pickups = addressesFor(addresses, "pickup");
  return pickups.find((address) => /default|home/i.test(address.label)) ?? pickups[0];
}

export function toLocation(address: SavedAddress): LocationSelection {
  return {
    formattedAddress: address.formattedAddress,
    latitude: address.latitude,
    longitude: address.longitude,
    ...(address.placeId ? { placeId: address.placeId } : {}),
  };
}

/** The saved address that already holds this place, if any (mobile _findMatchingSavedAddress). */
export function matchingSaved(
  addresses: SavedAddress[],
  location: LocationSelection | undefined,
  leg: "pickup" | "delivery",
) {
  if (!location) return undefined;
  return addressesFor(addresses, leg).find((address) =>
    isSameLocation(toLocation(address), location),
  );
}

/** The last pickup day offered: 90 days from the earliest bookable one. */
export function latestPickup(settings: ShippingSettings | undefined, today = manilaToday()) {
  const earliest = settings?.earliestBookablePickupDate ?? addDays(today, 1);
  return addDays(earliest > today ? earliest : today, PICKUP_WINDOW_DAYS);
}

/** First dates: pickup on the earliest bookable day, delivery the day after. */
export function initialDates(settings: ShippingSettings | undefined, today = manilaToday()) {
  const pickup = settings?.earliestBookablePickupDate ?? addDays(today, 1);
  return { pickupDate: pickup, deliveryDate: addDays(pickup, 1) };
}

/** Moving the pickup past the delivery moves the delivery to the day after (mobile :270-273). */
export function withPickupDate(draft: BookingDraft, pickupDate: string): BookingDraft {
  const deliveryDate =
    draft.deliveryDate && draft.deliveryDate >= pickupDate
      ? draft.deliveryDate
      : addDays(pickupDate, 1);
  return { ...draft, pickupDate, deliveryDate };
}

export type FieldErrors = Partial<
  Record<
    | "service"
    | "pickup"
    | "dropoff"
    | "recipientName"
    | "recipientContact"
    | "itemDescription"
    | "parcel"
    | "itemAmount"
    | "pickupDate"
    | "deliveryDate"
    | "pickupLabel"
    | "recipientLabel"
    | "recipientNotes",
    string
  >
>;

/** Field order for moving focus to the first problem. */
export const FIELD_ORDER: (keyof FieldErrors)[] = [
  "service",
  "pickup",
  "pickupLabel",
  "dropoff",
  "recipientName",
  "recipientContact",
  "recipientLabel",
  "recipientNotes",
  "itemDescription",
  "parcel",
  "itemAmount",
  "pickupDate",
  "deliveryDate",
];

export type SaveChoice = { save: boolean; label: string; notes?: string };

function firstIssue(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? undefined : result.error?.issues[0]?.message;
}

function measurement(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  return Number(trimmed);
}

/** Every problem the member can fix, keyed by field. Empty when the draft can be sent. */
export function validateDraft(
  draft: BookingDraft,
  service: Service,
  settings: ShippingSettings | undefined,
  saves: { pickup?: SaveChoice; recipient?: SaveChoice },
  today = manilaToday(),
): FieldErrors {
  const errors: FieldErrors = {};
  const areas = settings?.coverageAreas;
  if (!locationSchema.safeParse(draft.pickup).success) errors.pickup = "Choose the pickup address.";
  else if (areas && !withinCoverage(draft.pickup!, areas))
    errors.pickup = "We don't deliver here yet. Choose a place inside the delivery area.";
  if (!locationSchema.safeParse(draft.dropoff).success)
    errors.dropoff = "Choose the delivery address.";
  else if (areas && !withinCoverage(draft.dropoff!, areas))
    errors.dropoff = "We don't deliver here yet. Choose a place inside the delivery area.";
  else if (draft.pickup && isSameLocation(draft.pickup, draft.dropoff!))
    errors.dropoff = SAME_ADDRESS_MESSAGE;
  errors.recipientName = draft.recipientName.trim()
    ? firstIssue(personName.safeParse(draft.recipientName))
    : "Enter the recipient's name.";
  errors.recipientContact = firstIssue(philippineMobile.safeParse(draft.recipientContact));
  errors.itemDescription = firstIssue(itemDescription.safeParse(draft.itemDescription));
  const sides = {
    itemLengthCm: measurement(draft.lengthCm),
    itemWidthCm: measurement(draft.widthCm),
    itemHeightCm: measurement(draft.heightCm),
  };
  const weight = measurement(draft.weightKg);
  const numbers = [...Object.values(sides), weight].filter((value) => value !== undefined);
  if (numbers.some((value) => !Number.isFinite(value)))
    errors.parcel = "Use numbers for the size and weight.";
  else if (!allDimensionsOrNone(sides)) errors.parcel = DIMENSIONS_MESSAGE;
  else if (
    Object.values(sides).some(
      (side) =>
        side !== undefined && (side < LIMITS.dimensionCm.min || side > LIMITS.dimensionCm.max),
    )
  )
    errors.parcel = "Each side must be more than 0 and at most 300 cm.";
  else if (weight !== undefined && (weight < LIMITS.weightKg.min || weight > LIMITS.weightKg.max))
    errors.parcel = "Weight must be more than 0 and at most 100 kg.";
  else if (draft.handlingNotes.length > LIMITS.notes)
    errors.parcel = "Use 300 characters or fewer for handling notes.";
  if (draft.cod) {
    const centavos = moneyCentavos(draft.itemAmount);
    if (centavos === undefined || centavos <= 0)
      errors.itemAmount = "Enter the item amount, with at most two decimal places.";
    else if (centavos > LIMITS.codAmountMax * 100)
      errors.itemAmount = "Item amount cannot exceed 1,000,000.";
  }
  if (service === "scheduled") {
    const earliest = settings?.earliestBookablePickupDate ?? addDays(today, 1);
    const latest = latestPickup(settings, today);
    if (!dateOnly.safeParse(draft.pickupDate).success) errors.pickupDate = "Choose a pickup date.";
    else if (draft.pickupDate < earliest)
      errors.pickupDate = `Choose ${longDate(earliest)} or later.`;
    else if (draft.pickupDate > latest)
      errors.pickupDate = `Choose a date up to ${longDate(latest)}.`;
  }
  const deliveryFrom = service === "scheduled" ? draft.pickupDate : today;
  if (!dateOnly.safeParse(draft.deliveryDate).success)
    errors.deliveryDate = "Choose a delivery date.";
  else if (deliveryFrom && draft.deliveryDate < deliveryFrom)
    errors.deliveryDate =
      service === "scheduled" ? "Delivery can't be before pickup." : "Choose today or later.";
  for (const [key, choice, label] of [
    ["pickupLabel", saves.pickup, "pickup"],
    ["recipientLabel", saves.recipient, "recipient"],
  ] as const) {
    if (!choice?.save) continue;
    const trimmed = choice.label.trim();
    if (!trimmed) errors[key] = `Name this ${label} address.`;
    else if (trimmed.length > LIMITS.label) errors[key] = "Use 40 characters or fewer.";
  }
  if (saves.recipient?.save && saves.recipient.notes)
    errors.recipientNotes = firstIssue(notes.safeParse(saves.recipient.notes));
  for (const key of Object.keys(errors) as (keyof FieldErrors)[])
    if (!errors[key]) delete errors[key];
  return errors;
}

/** What changed in the settings since the member saw them, in their words. */
export function settingsChange(before: ShippingSettings, after: ShippingSettings) {
  if (before.deliveryFeePhp !== after.deliveryFeePhp) return "The delivery fee changed.";
  if (before.earliestBookablePickupDate !== after.earliestBookablePickupDate)
    return `The earliest pickup is now ${longDate(after.earliestBookablePickupDate)}.`;
  if (before.cutoffTime !== after.cutoffTime) return "The daily booking cutoff changed.";
  if (JSON.stringify(before.coverageAreas) !== JSON.stringify(after.coverageAreas))
    return "The delivery area changed. Check both addresses.";
  return undefined;
}

/** "8:00 PM" from the settings cutoff "20:00". */
export function cutoffLabel(cutoff: string) {
  const [hours, minutes] = cutoff.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}
