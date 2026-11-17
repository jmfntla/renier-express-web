import * as z from "zod";

// Member input rules, copied from renier-express so the website accepts exactly
// what the backend and the mobile app accept:
// - backend/src/common/validation/input-rules.ts (booking fields)
// - backend/src/modules/auth/dto/register.dto.ts (registration name and password)
// - mobile/lib/utils/validators.dart (the same rules applied to profile and address forms)
// Update this file when those change.

export const PHILIPPINE_MOBILE_PATTERN = /^09\d{9}$/;
export const PERSON_NAME_PATTERN = /^[A-Za-zÑñ][A-Za-zÑñ0-9 .,'#-]*[A-Za-zÑñ0-9.]$/;
export const PERSON_NAME_HAS_LETTERS = /[A-Za-zÑñ].*[A-Za-zÑñ]/;
// Registration is stricter than other name fields on the backend.
export const REGISTRATION_NAME_PATTERN = /^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/;

export const LIMITS = {
  personName: { min: 2, max: 100 },
  address: { min: 5, max: 250 },
  itemDescription: { min: 3, max: 500 },
  notes: 300,
  // Saved-address label. The backend has no limit; mobile caps it at 40
  // (saved_addresses_screen.dart:483), so the website follows mobile.
  label: 40,
  codAmountMax: 1_000_000,
  // backend/src/modules/booking/dto/item-handling.dto.ts
  // Creating a booking requires all four measurements (renier-express#124).
  dimensionCm: { min: 0.1, max: 100 },
  weightKg: { min: 0.01, max: 2 },
  email: 254,
  password: { min: 8, max: 256 },
} as const;

const PERSON_NAME_MESSAGE =
  "Start with a letter and use at least two letters. Spaces, digits, apostrophes, hyphens and periods are allowed.";

/** Accepts 09XXXXXXXXX, +639XXXXXXXXX, spaces and dashes, and sends 09XXXXXXXXX. */
export const philippineMobile = z
  .string()
  .transform((value) =>
    value
      .trim()
      .replace(/[\s-]/g, "")
      .replace(/^\+63(?=9)/, "0"),
  )
  .pipe(
    z
      .string()
      .min(1, "Enter a mobile number.")
      .regex(PHILIPPINE_MOBILE_PATTERN, "Enter an 11-digit mobile number starting with 09."),
  );

export const personName = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .min(LIMITS.personName.min, "Use at least 2 letters.")
  .max(LIMITS.personName.max, "Use 100 characters or fewer.")
  .regex(PERSON_NAME_PATTERN, PERSON_NAME_MESSAGE)
  .regex(PERSON_NAME_HAS_LETTERS, PERSON_NAME_MESSAGE);

export const registrationName = z
  .string()
  .trim()
  .min(LIMITS.personName.min, "Use at least 2 letters.")
  .max(LIMITS.personName.max, "Use 100 characters or fewer.")
  .regex(REGISTRATION_NAME_PATTERN, "Use letters, spaces, apostrophes or hyphens.");

/** Registration keeps separate name fields and sends the backend one fullName. */
export function joinRegistrationName(firstName: string, lastName: string) {
  return `${firstName.trim()} ${lastName.trim()}`;
}

function registrationNamePart(label: string) {
  return z
    .string()
    .trim()
    .superRefine((value, context) => {
      if (!value) {
        context.addIssue({ code: "custom", message: `Enter your ${label} name.` });
      } else if (!REGISTRATION_NAME_PATTERN.test(value)) {
        context.addIssue({
          code: "custom",
          message: "Use letters, spaces, apostrophes or hyphens.",
        });
      }
    });
}

export const registrationNames = z
  .object({
    firstName: registrationNamePart("first"),
    lastName: registrationNamePart("last"),
  })
  .superRefine((values, context) => {
    if (joinRegistrationName(values.firstName, values.lastName).length > LIMITS.personName.max) {
      context.addIssue({
        code: "custom",
        path: ["lastName"],
        message: "First and last name together must be 100 characters or fewer.",
      });
    }
  });

export const addressText = z
  .string()
  .trim()
  .min(LIMITS.address.min, "Address is too short. Include the street and barangay.")
  .max(LIMITS.address.max, "Use 250 characters or fewer for the address.");

export const itemDescription = z
  .string()
  .trim()
  .min(1, "Describe what you are sending.")
  .min(LIMITS.itemDescription.min, "Describe the item in at least 3 characters.")
  .max(LIMITS.itemDescription.max, "Keep the description under 500 characters.");

export const addressLabel = z
  .string()
  .trim()
  .min(1, "Name this address.")
  .max(LIMITS.label, "Use 40 characters or fewer.");

export const notes = z.string().trim().max(LIMITS.notes, "Use 300 characters or fewer.");

export const strongPassword = z
  .string()
  .min(LIMITS.password.min, "Use at least 8 characters.")
  .max(LIMITS.password.max)
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
    "Include uppercase, lowercase, a number and a symbol.",
  );

/**
 * The strongPassword rules one by one, for the live checklist under a new
 * password. The checklist only advises; strongPassword decides.
 */
export function passwordChecks(value: string) {
  return [
    { label: "At least 8 characters", met: value.length >= LIMITS.password.min },
    {
      label: "An uppercase and a lowercase letter",
      met: /[A-Z]/.test(value) && /[a-z]/.test(value),
    },
    { label: "A number", met: /\d/.test(value) },
    { label: "A symbol, such as ! or #", met: /[^A-Za-z0-9]/.test(value) },
  ];
}

export const codAmount = z
  .number()
  .nonnegative()
  .max(LIMITS.codAmountMax, "Item amount cannot exceed 1,000,000.")
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.001,
    "Use at most two decimal places.",
  );

const maxDecimals = (places: number) => (value: number) => {
  const scale = 10 ** places;
  return Math.abs(value * scale - Math.round(value * scale)) < 0.001;
};

/**
 * A required parcel measurement, with the backend's messages and in its order:
 * required, number with two decimals (three for weight), minimum, maximum (item-handling.dto.ts
 * and normalizeItemHandling in booking.service.ts).
 */
function measurement(label: string, limits: { min: number; max: number }, unit: "cm" | "kg") {
  // Weight takes 3 places so a gram entry fits (e.g. 125 g = 0.125 kg); the minimum stays 0.01 kg.
  const places = unit === "kg" ? 3 : 2;
  const notANumber = `${label} must be a number with at most ${places} decimal places.`;
  return z
    .number({
      error: (issue) => (issue.input == null ? `${label} is required.` : notANumber),
    })
    .refine(maxDecimals(places), notANumber)
    .min(limits.min, `${label} must be at least ${limits.min} ${unit}.`)
    .superRefine((value, context) => {
      if (value > limits.max) {
        context.addIssue({
          code: "custom",
          message: `${label} is ${value} ${unit}. The maximum is ${limits.max} ${unit}.`,
        });
      }
    });
}

/**
 * Parcel details on a new booking. Length, width, height and weight are
 * required; the handling flags and notes are optional. Shared by scheduled and
 * same-day bookings. Existing orders may still carry blank or larger values,
 * so these rules apply only to creating a booking.
 */
export const itemHandling = {
  itemLengthCm: measurement("Length", LIMITS.dimensionCm, "cm"),
  itemWidthCm: measurement("Width", LIMITS.dimensionCm, "cm"),
  itemHeightCm: measurement("Height", LIMITS.dimensionCm, "cm"),
  itemWeightKg: measurement("Weight", LIMITS.weightKg, "kg"),
  isFragile: z.boolean().optional(),
  isPerishable: z.boolean().optional(),
  keepUpright: z.boolean().optional(),
  handlingNotes: z
    .string()
    .trim()
    .min(1)
    .max(LIMITS.notes, "Use 300 characters or fewer.")
    .optional(),
};

/** For optional fields that a form sends as "" when left blank. Blank stays "" so edits can clear it. */
export function blankOr<T extends z.ZodType<unknown, string>>(schema: T) {
  return z.string().transform((value, context): z.output<T> | "" => {
    if (value.trim() === "") return "";
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      context.addIssue({ code: "custom", message: issue.message });
    }
    return z.NEVER;
  });
}

/** The 6-digit code the backend emails for password reset and email changes. */
export const emailCode = z
  .string()
  .transform((value) => value.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your email."));
