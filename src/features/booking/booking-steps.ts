// The app's booking stages (create_booking_screen.dart _stepTitles): each
// field belongs to one step, Next checks only the step on screen, and Book
// checks every step and returns to the first one with a problem.
import { FIELD_ORDER, type FieldErrors } from "./booking-rules";

export const BOOKING_STEPS = ["Addresses", "Parcel", "Schedule", "Review"] as const;
export const REVIEW_STEP = BOOKING_STEPS.length - 1;

/** The step that holds each field. */
export const FIELD_STEP: Record<keyof FieldErrors, number> = {
  service: 0,
  pickup: 0,
  pickupLabel: 0,
  dropoff: 0,
  recipientName: 0,
  recipientContact: 0,
  recipientLabel: 0,
  recipientNotes: 0,
  itemDescription: 1,
  lengthCm: 1,
  widthCm: 1,
  heightCm: 1,
  weightKg: 1,
  handlingNotes: 1,
  itemAmount: 1,
  pickupDate: 2,
  deliveryDate: 2,
};

/** The problems on one step. */
export function stepErrors(errors: FieldErrors, step: number): FieldErrors {
  const found: FieldErrors = {};
  for (const key of Object.keys(errors) as (keyof FieldErrors)[]) {
    if (FIELD_STEP[key] === step) found[key] = errors[key];
  }
  return found;
}

/** The first step with a problem, in field order, or undefined when there is none. */
export function firstStepWithErrors(errors: FieldErrors) {
  const first = FIELD_ORDER.find((key) => errors[key]);
  return first === undefined ? undefined : FIELD_STEP[first];
}

/** The problems on steps the member has tried to leave (Next or Book pressed). */
export function shownStepErrors(errors: FieldErrors, steps: ReadonlySet<number>): FieldErrors {
  const found: FieldErrors = {};
  for (const key of Object.keys(errors) as (keyof FieldErrors)[]) {
    if (steps.has(FIELD_STEP[key])) found[key] = errors[key];
  }
  return found;
}
