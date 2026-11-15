import { describe, expect, it } from "vitest";
import {
  blankOr,
  codAmount,
  itemDescription,
  itemHandling,
  personName,
  philippineMobile,
  strongPassword,
} from "@/lib/api/input-rules";
import { profileInputSchema, profileSchema } from "@/lib/api/contracts";
import {
  addressInput,
  addressPayload,
  intradayBookingInput,
  savedAddress,
  scheduledBookingInput,
} from "@/lib/api/shipping";

// Cases follow renier-express backend/src/modules/booking/dto/create-booking.dto.spec.ts.
const booking = {
  pickupAddress: "456 Taft Ave, Ermita, Manila",
  pickupLat: 14.5672,
  pickupLng: 120.9942,
  dropoffAddress: "789 EDSA, Quezon City",
  dropoffLat: 14.6349,
  dropoffLng: 121.0432,
  recipientName: "Maria Santos",
  recipientContact: "09181234567",
  preferredPickupDate: "2099-05-05",
  preferredDeliveryDate: "2099-05-05",
  itemDescription: "Documents and a laptop charger",
  itemLengthCm: 30,
  itemWidthCm: 20,
  itemHeightCm: 15,
  itemWeightKg: 1.5,
  paymentOnDelivery: false,
  codAmount: 0,
};

describe("shared input rules", () => {
  it("normalizes Philippine mobile numbers to 09XXXXXXXXX", () => {
    expect(philippineMobile.parse("09171234567")).toBe("09171234567");
    expect(philippineMobile.parse("+63 917-123-4567")).toBe("09171234567");
  });

  it.each(["not a number", "0917123456", "091712345678", "19171234567", "", "+6309171234567"])(
    "rejects the mobile number %j",
    (value) => {
      expect(philippineMobile.safeParse(value).success).toBe(false);
    },
  );

  it.each([
    "Ma. Cristina O'Brien-Santos",
    "Niña Reyes",
    "Jose P. Rizal",
    "Store 5",
    "Rm 302 Maria",
  ])("accepts the name %j", (value) => {
    expect(personName.safeParse(value).success).toBe(true);
  });

  it.each(["", "   ", "A", "<script>alert(1)</script>", "https://evil.test/x", "09171234567"])(
    "rejects the name %j",
    (value) => {
      expect(personName.safeParse(value).success).toBe(false);
    },
  );

  it("bounds item descriptions and COD amounts like the backend", () => {
    expect(itemDescription.safeParse("ab").success).toBe(false);
    expect(itemDescription.safeParse("x".repeat(501)).success).toBe(false);
    expect(codAmount.safeParse(1_000_000).success).toBe(true);
    expect(codAmount.safeParse(1_000_001).success).toBe(false);
    expect(codAmount.safeParse(10.555).success).toBe(false);
  });

  it("requires a strong password", () => {
    expect(strongPassword.safeParse("replacement-pass").success).toBe(false);
    expect(strongPassword.safeParse("Replacement-pass1").success).toBe(true);
  });

  it("keeps blank optional fields blank and reports the field's own message", () => {
    const optionalMobile = blankOr(philippineMobile);
    expect(optionalMobile.parse("  ")).toBe("");
    expect(optionalMobile.parse("+639171234567")).toBe("09171234567");
    const failure = optionalMobile.safeParse("12345");
    expect(failure.success).toBe(false);
    expect(failure.error?.issues[0].message).toBe(
      "Enter an 11-digit mobile number starting with 09.",
    );
  });
});

describe("schemas built on the shared rules", () => {
  it("accepts a valid scheduled booking and normalizes the recipient number", () => {
    const parsed = scheduledBookingInput.parse({ ...booking, recipientContact: "+639181234567" });
    expect(parsed.recipientContact).toBe("09181234567");
  });

  it.each([
    ["recipientName", "A"],
    ["pickupAddress", "Ab"],
    ["dropoffAddress", "x".repeat(251)],
    ["itemDescription", "x".repeat(501)],
  ])("rejects a scheduled booking with an invalid %s", (field, value) => {
    expect(scheduledBookingInput.safeParse({ ...booking, [field]: value }).success).toBe(false);
  });

  it("applies the same rules to same-day requests", () => {
    const sameDay = {
      pickupAddress: booking.pickupAddress,
      pickupLatitude: booking.pickupLat,
      pickupLongitude: booking.pickupLng,
      dropoffAddress: booking.dropoffAddress,
      dropoffLatitude: booking.dropoffLat,
      dropoffLongitude: booking.dropoffLng,
      recipientName: booking.recipientName,
      recipientContact: booking.recipientContact,
      preferredDeliveryDate: booking.preferredDeliveryDate,
      itemDescription: booking.itemDescription,
      itemLengthCm: booking.itemLengthCm,
      itemWidthCm: booking.itemWidthCm,
      itemHeightCm: booking.itemHeightCm,
      itemWeightKg: booking.itemWeightKg,
      paymentOnDelivery: true,
      codAmount: 250,
    };
    expect(intradayBookingInput.safeParse(sameDay).success).toBe(true);
    expect(intradayBookingInput.safeParse({ ...sameDay, codAmount: 2_000_000 }).success).toBe(
      false,
    );
  });

  it("requires the address contact name and mobile, as mobile does, and caps the label at 40", () => {
    const address = {
      label: "Home",
      formattedAddress: "456 Taft Ave, Ermita, Manila",
      latitude: 14.5672,
      longitude: 120.9942,
      addressType: "sender",
      personName: "Juan Cruz",
      contactNumber: "0917 123 4567",
      isDefault: false,
    };
    expect(addressInput.parse(address)).toMatchObject({ contactNumber: "09171234567" });
    expect(addressInput.safeParse({ ...address, personName: "" }).success).toBe(false);
    expect(addressInput.safeParse({ ...address, contactNumber: "" }).success).toBe(false);
    expect(addressInput.safeParse({ ...address, contactNumber: "12345" }).success).toBe(false);
    expect(addressInput.safeParse({ ...address, notes: "x".repeat(301) }).success).toBe(false);
    expect(addressInput.safeParse({ ...address, label: "x".repeat(41) }).success).toBe(false);
    expect(addressInput.safeParse({ ...address, label: "x".repeat(40) }).success).toBe(true);
  });

  it("still opens older saved addresses that predate the current rules", () => {
    const legacy = savedAddress.parse({
      id: "a-1",
      label: "Old",
      formattedAddress: "Ab",
      latitude: 14.5,
      longitude: 121,
      contactNumber: "+63 917 123 4567",
      notes: "x".repeat(1000),
      isDefault: false,
      createdAt: "2026-01-01T00:00:00Z",
    });
    expect(() => addressPayload(legacy)).not.toThrow();
  });

  it("checks profile edits with the mobile app's name and number rules", () => {
    expect(
      profileInputSchema.parse({ fullName: "Juan Dela Cruz", contactNumber: "+639171234567" }),
    ).toEqual({ fullName: "Juan Dela Cruz", contactNumber: "09171234567" });
    expect(
      profileInputSchema.safeParse({ fullName: "Juan", contactNumber: "1234567" }).success,
    ).toBe(false);
  });

  it("keeps the email and onboarding state that GET /me returns", () => {
    const profile = profileSchema.parse({
      id: "m-1",
      fullName: "Juan Dela Cruz",
      email: "juan@example.com",
      contactNumber: "09171234567",
      role: "member",
      registrationStatus: "approved",
      isActive: true,
      createdAt: "2026-01-01T00:00:00Z",
      emailVerifiedAt: null,
      pendingEmail: "new@example.com",
      onboardingCompletedAt: "2026-10-01T00:00:00Z",
      passwordHash: "secret",
    });
    expect(profile).toMatchObject({
      emailVerifiedAt: null,
      pendingEmail: "new@example.com",
      onboardingCompletedAt: "2026-10-01T00:00:00Z",
    });
    expect(profile).not.toHaveProperty("passwordHash");
  });
});

// Messages from renier-express backend/src/modules/booking/dto/item-handling.dto.ts.
describe("parcel measurements on a new booking", () => {
  const firstMessage = (schema: (typeof itemHandling)["itemLengthCm"], value: unknown) => {
    const result = schema.safeParse(value);
    return result.success ? undefined : result.error.issues[0].message;
  };

  it.each([
    ["itemLengthCm", "Length"],
    ["itemWidthCm", "Width"],
    ["itemHeightCm", "Height"],
  ] as const)("%s is required, at least 0.1 and at most 100 cm", (key, label) => {
    const side = itemHandling[key];
    expect(firstMessage(side, undefined)).toBe(`${label} is required.`);
    expect(firstMessage(side, null)).toBe(`${label} is required.`);
    expect(firstMessage(side, Number.NaN)).toBe(
      `${label} must be a number with at most 2 decimal places.`,
    );
    expect(firstMessage(side, "text")).toBe(
      `${label} must be a number with at most 2 decimal places.`,
    );
    expect(firstMessage(side, 10.125)).toBe(
      `${label} must be a number with at most 2 decimal places.`,
    );
    expect(firstMessage(side, 0.09)).toBe(`${label} must be at least 0.1 cm.`);
    expect(firstMessage(side, 100.01)).toBe(`${label} is 100.01 cm. The maximum is 100 cm.`);
    expect(firstMessage(side, 0.1)).toBeUndefined();
    expect(firstMessage(side, 100)).toBeUndefined();
  });

  it("weight is required, at least 0.01 and at most 2 kg", () => {
    const weight = itemHandling.itemWeightKg;
    expect(firstMessage(weight, undefined)).toBe("Weight is required.");
    expect(firstMessage(weight, "text")).toBe(
      "Weight must be a number with at most 3 decimal places.",
    );
    expect(firstMessage(weight, 0)).toBe("Weight must be at least 0.01 kg.");
    expect(firstMessage(weight, 2.01)).toBe("Weight is 2.01 kg. The maximum is 2 kg.");
    expect(firstMessage(weight, 1.2555)).toBe(
      "Weight must be a number with at most 3 decimal places.",
    );
    expect(firstMessage(weight, 0.125)).toBeUndefined();
    expect(firstMessage(weight, 0.01)).toBeUndefined();
    expect(firstMessage(weight, 2)).toBeUndefined();
  });
});
