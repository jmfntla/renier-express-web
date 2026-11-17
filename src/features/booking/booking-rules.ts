// Booking rules that mobile applies (create_booking_screen.dart) and the field
// checks the one-page form shows at each field (orders-and-booking.md §3.2).
import {
  dateOnly,
  locationSchema,
  moneyCentavos,
  toLocation,
  withinCoverage,
  type LocationSelection,
  type SavedAddress,
  type ShippingSettings,
} from "@/lib/api/shipping";
import {
  itemDescription,
  itemHandling,
  LIMITS,
  notes,
  personName,
  philippineMobile,
} from "@/lib/api/input-rules";
import { isSameLocation, SAME_ADDRESS_MESSAGE } from "@/lib/api/distinct-addresses";
import { addDays, longDate, manilaToday } from "@/lib/format";
import {
  measurementValue,
  weightKgFrom,
  type BookingDraft,
} from "@/features/bookings/booking-draft";

export type Service = "scheduled" | "intraday";

/** Mobile caps pickup and delivery at 90 days from Manila today (create_booking_screen.dart:262-282). */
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

export { toLocation };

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

/** The last pickup and delivery day offered: 90 days from Manila today. */
export function latestPickup(_settings: ShippingSettings | undefined, today = manilaToday()) {
  return addDays(today, PICKUP_WINDOW_DAYS);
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
    | "lengthCm"
    | "widthCm"
    | "heightCm"
    | "weightKg"
    | "handlingNotes"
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
  "lengthCm",
  "widthCm",
  "heightCm",
  "weightKg",
  "handlingNotes",
  "itemAmount",
  "pickupDate",
  "deliveryDate",
];

export type SaveChoice = { save: boolean; label: string; notes?: string };

function firstIssue(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? undefined : result.error?.issues[0]?.message;
}

const SIDES = [
  ["lengthCm", itemHandling.itemLengthCm],
  ["widthCm", itemHandling.itemWidthCm],
  ["heightCm", itemHandling.itemHeightCm],
] as const;

/** Grams accepted by the app's gram entry: 10 g (0.01 kg) to 2000 g (2 kg). */
export const GRAM_LIMITS = {
  min: Math.round(LIMITS.weightKg.min * 1000),
  max: Math.round(LIMITS.weightKg.max * 1000),
};

/**
 * The weight's problem, if any. Kilograms use the backend's rule; grams use
 * the app's messages (Validators.parcelMeasurement with WeightUnit.g), and
 * what is sent is then converted to kilograms with 3 decimals.
 */
export function weightError(draft: Pick<BookingDraft, "weight" | "weightUnit">) {
  if (draft.weightUnit === "kg")
    return firstIssue(itemHandling.itemWeightKg.safeParse(measurementValue(draft.weight)));
  const raw = draft.weight.trim();
  if (!raw) return "Weight is required.";
  const grams = Number(raw);
  if (!Number.isFinite(grams)) return "Weight must be a number.";
  if (!/^\d+$/.test(raw)) return "Weight must be a whole number of grams.";
  if (grams < GRAM_LIMITS.min) return `Weight must be at least ${GRAM_LIMITS.min} g.`;
  if (grams > GRAM_LIMITS.max) return `Weight can be at most ${GRAM_LIMITS.max} g.`;
  return firstIssue(itemHandling.itemWeightKg.safeParse(weightKgFrom(raw, "g")));
}

/** Every problem the member can fix, keyed by field. Empty when the draft can be sent. */
export function validateDraft(
  draft: BookingDraft,
  service: Service,
  settings: ShippingSettings | undefined,
  saves: { pickup?: SaveChoice; recipient?: SaveChoice },
  today = manilaToday(),
  saved: SavedAddress[] = [],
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
  for (const [key, rule] of SIDES)
    errors[key] = firstIssue(rule.safeParse(measurementValue(draft[key])));
  errors.weightKg = weightError(draft);
  if (draft.handlingNotes.length > LIMITS.notes)
    errors.handlingNotes = "Use 300 characters or fewer for handling notes.";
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
  else if (draft.deliveryDate > latestPickup(settings, today))
    errors.deliveryDate = `Choose a date up to ${longDate(latestPickup(settings, today))}.`;
  for (const [key, choice, label, leg] of [
    ["pickupLabel", saves.pickup, "pickup", "pickup"],
    ["recipientLabel", saves.recipient, "recipient", "delivery"],
  ] as const) {
    if (!choice?.save) continue;
    const trimmed = choice.label.trim();
    if (!trimmed) errors[key] = `Name this ${label} address.`;
    else if (trimmed.length > LIMITS.label) errors[key] = "Use 40 characters or fewer.";
    else errors[key] = duplicateLabel(addressesFor(saved, leg), trimmed);
  }
  if (saves.recipient?.save && saves.recipient.notes)
    errors.recipientNotes = firstIssue(notes.safeParse(saves.recipient.notes));
  for (const key of Object.keys(errors) as (keyof FieldErrors)[])
    if (!errors[key]) delete errors[key];
  return errors;
}

/**
 * The app refuses a saved-address name already used on the same side
 * (create_booking_screen.dart _showSaveAddressDialog), ignoring case.
 */
export function duplicateLabel(addresses: SavedAddress[], label: string) {
  const taken = addresses.find(
    (address) => address.label.trim().toLowerCase() === label.trim().toLowerCase(),
  );
  if (!taken) return undefined;
  const name = taken.label.trim();
  return `You already have an address called ${name}. Use a different name, such as ${name}, Malolos.`;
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
