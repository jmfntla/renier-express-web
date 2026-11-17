// The parcel measurements every new booking needs (renier-express#124), and a
// copy of the backend's check (normalizeItemHandling in booking.service.ts and
// item-handling.dto.ts) so booking mocks refuse what the backend refuses.
// Written out on purpose instead of importing the website's own rules: the
// mock stands in for the backend, not for the website.
import { expect, type Page } from "@playwright/test";
import type { ApiCall, Handler, Reply } from "./mock-api";

/** A valid parcel as the member types it. */
export const PARCEL = { length: "30", width: "20", height: "15", weight: "1.5" };

/** The same parcel as the booking request sends it. */
export const SENT_PARCEL = {
  itemLengthCm: 30,
  itemWidthCm: 20,
  itemHeightCm: 15,
  itemWeightKg: 1.5,
};

/** Fills Length, Width, Height and Weight (in kg) on the booking form's Parcel step. */
export async function fillParcel(page: Page, values: Partial<typeof PARCEL> = {}) {
  const parcel = { ...PARCEL, ...values };
  await page.getByLabel("Length (cm)").fill(parcel.length);
  await page.getByLabel("Width (cm)").fill(parcel.width);
  await page.getByLabel("Height (cm)").fill(parcel.height);
  await page.getByLabel("Weight (kg)").fill(parcel.weight);
}

/** Presses Next (or "Save and review" after Edit) on the booking steps. */
export async function nextStep(page: Page) {
  await page.getByRole("button", { name: /^(Next|Save and review)$/ }).click();
}

/** Checks which booking step is on screen ("Addresses", "Parcel", "Schedule", "Review"). */
export async function expectStep(page: Page, title: string) {
  await expect(page.locator("#booking-step-title")).toHaveText(new RegExp(`: ${title}$`));
}

/** On the Parcel step: describes and measures a valid parcel, then goes on to Review. */
export async function parcelToReview(page: Page, values: Partial<typeof PARCEL> = {}) {
  await expectStep(page, "Parcel");
  await page.getByLabel("What are you sending?").fill("Test parcel");
  await fillParcel(page, values);
  await nextStep(page);
  await expectStep(page, "Schedule");
  await nextStep(page);
  await expectStep(page, "Review");
}

// Weight takes 3 decimals since renier-express e11e8a1 (whole grams); sides take 2.
const MEASUREMENTS = [
  ["itemLengthCm", "Length", 0.1, 100, "cm", 2],
  ["itemWidthCm", "Width", 0.1, 100, "cm", 2],
  ["itemHeightCm", "Height", 0.1, 100, "cm", 2],
  ["itemWeightKg", "Weight", 0.01, 2, "kg", 3],
] as const;

function hasDecimals(value: number, places: number) {
  const scale = 10 ** places;
  return Math.abs(value * scale - Math.round(value * scale)) < 1e-9;
}

/** The backend's 400 message for a booking body's parcel, or undefined when it is valid. */
export function parcelRefusal(body: unknown) {
  const fields = (body ?? {}) as Record<string, unknown>;
  for (const [key, label, minimum, maximum, unit, places] of MEASUREMENTS) {
    const value = fields[key];
    if (value === undefined || value === null || value === "") return `${label} is required.`;
    if (typeof value !== "number" || !Number.isFinite(value) || !hasDecimals(value, places))
      return `${label} must be a number with at most ${places} decimal places.`;
    if (value < minimum) return `${label} must be at least ${minimum} ${unit}.`;
    if (value > maximum)
      return unit === "kg" ? "Weight can be at most 2 kg." : "Each side can be at most 100 cm.";
  }
  return undefined;
}

/**
 * Answers a booking write like the backend: a 400 with its message when the
 * parcel is missing or out of limits, otherwise `reply`.
 */
export function backendBooking(
  reply: Reply | ((call: ApiCall) => Reply | Promise<Reply>),
): Handler {
  return (call) => {
    const refusal = parcelRefusal(call.body);
    if (refusal) return { status: 400, json: { message: refusal } };
    return typeof reply === "function" ? reply(call) : reply;
  };
}
