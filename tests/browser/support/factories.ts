// Fixture builders for browser tests. Each builder parses its result with the
// website's own Zod schema and rejects fields the schema does not know, so a
// fixture cannot drift from the contract. The result is the parsed output: what
// the website's /api routes return to the browser after the server has parsed
// the backend's answer (for example, null optional fields become absent).
import { fixtureDay } from "./dates";
import { z } from "zod";
import { profileSchema } from "@/lib/api/contracts";
import { orderDetail, orderPage, orderSummary } from "@/lib/api/bookings";
import { notice, preferences as preferencesSchema } from "@/lib/api/notifications";
import { deletionRequest as deletionRequestSchema } from "@/lib/api/account-lifecycle";
import { ratingResult } from "@/lib/api/order-actions";
import { proofSchema, trackingSchema } from "@/lib/api/order-evidence";
import {
  bookingCreated,
  capacitySchema,
  intradayCreated,
  savedAddress,
  shippingSettings,
} from "@/lib/api/shipping";

type Input<T extends z.ZodType> = z.input<T>;

function knownKeys(schema: z.ZodType): Set<string> | undefined {
  return schema instanceof z.ZodObject ? new Set(Object.keys(schema.shape)) : undefined;
}

/** Parses `value` with `schema`, refuses unknown top-level fields, and returns the parsed value. */
export function checked<T extends z.ZodType>(
  schema: T,
  value: Input<T>,
  name: string,
): z.output<T> {
  const keys = knownKeys(schema);
  if (keys && value && typeof value === "object") {
    const unknown = Object.keys(value).filter((key) => !keys.has(key));
    if (unknown.length)
      throw new Error(`${name} fixture has unknown fields: ${unknown.join(", ")}`);
  }
  const result = schema.safeParse(value);
  if (!result.success)
    throw new Error(`${name} fixture does not match the website contract:
${z.prettifyError(result.error)}`);
  return result.data;
}

export const PROFILE_DEFAULTS = {
  fullName: "Test Member",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01T00:00:00Z",
} as const;

/** The member profile, as /me returns it (and the fixture server answers it). */
export function profile(overrides: Partial<Input<typeof profileSchema>> & { id: string }) {
  return checked(profileSchema, { ...PROFILE_DEFAULTS, ...overrides }, "profile");
}

export function orderSummaryOf(overrides: Partial<Input<typeof orderSummary>> = {}) {
  return checked(
    orderSummary,
    {
      id: "order-1",
      referenceCode: "REF-001",
      currentStatus: "confirmed",
      recipientName: "Test Recipient",
      pickupAddress: "Test pickup",
      dropoffAddress: "Test delivery address",
      preferredPickupDate: "2026-10-01",
      preferredDeliveryDate: "2026-10-02",
      createdAt: "2026-09-01T00:00:00Z",
      ...overrides,
    },
    "order summary",
  );
}

export function ordersPage(
  items: Input<typeof orderSummary>[] = [],
  overrides: Partial<Omit<Input<typeof orderPage>, "items">> = {},
) {
  return checked(
    orderPage,
    {
      items,
      total: items.length,
      limit: 200,
      offset: 0,
      hasMore: false,
      ...overrides,
    },
    "orders page",
  );
}

const closedStatuses = [
  "order_placed",
  "delivered",
  "cancelled",
  "returned_to_sender",
  "rescheduled",
];
const afterPickupStatuses = [
  "out_for_pickup",
  "picked_up",
  "in_transit",
  "arrived_at_hub",
  "out_for_delivery",
  "delivered",
  "failed_attempt",
  "returned_to_sender",
];

/**
 * What the backend's getLegEditability (booking-edit-rules.ts) returns for a
 * status when no stop is on a confirmed batch. Tests of a batched leg pass
 * `editability` themselves.
 */
export function editabilityFor(status: string) {
  if (closedStatuses.includes(status))
    return {
      pickup: { locked: true, reason: "closed" as const },
      delivery: { locked: true, reason: "closed" as const },
    };
  const open = { locked: false, reason: null };
  const completed = { locked: true, reason: "completed" as const };
  return {
    pickup: afterPickupStatuses.includes(status) ? completed : open,
    delivery: status === "out_for_delivery" ? completed : open,
  };
}

export function orderDetailOf(overrides: Partial<Input<typeof orderDetail>> = {}) {
  return checked(
    orderDetail,
    {
      editability: editabilityFor(overrides.currentStatus ?? "confirmed"),
      id: "order-1",
      referenceCode: "REF-001",
      currentStatus: "confirmed",
      recipientName: "Test Recipient",
      recipientContact: "09123456789",
      pickupAddress: "Test pickup",
      dropoffAddress: "Test delivery",
      preferredPickupDate: "2099-10-01",
      preferredDeliveryDate: "2099-10-02",
      createdAt: "2026-09-01T00:00:00Z",
      itemDescription: "Test parcel",
      history: [],
      ...overrides,
    },
    "order detail",
  );
}

export function proof(overrides: Partial<Input<typeof proofSchema>> = {}) {
  return checked(
    proofSchema,
    {
      id: "proof-1",
      photoUrl: "https://media.example.invalid/proof.svg?version=1",
      capturedAt: "2026-09-07T00:00:00Z",
      latitude: 0,
      longitude: 0,
      remarks: "Received by recipient",
      ...overrides,
    },
    "proof",
  );
}

export function tracking(overrides: Partial<Input<typeof trackingSchema>> = {}) {
  return checked(
    trackingSchema,
    {
      available: true,
      status: "out_for_delivery",
      rider: {
        firstName: "Test",
        fullName: "Test Rider",
        contactNumber: "09123456789",
        vehiclePlate: "TEST-123",
        ratingAverage: 4.5,
        ratingCount: 10,
      },
      location: {
        latitude: 14.55,
        longitude: 121.02,
        accuracy: 12,
        recordedAt: "2020-09-07T00:00:00Z",
      },
      ...overrides,
    },
    "tracking",
  );
}

export function rating(overrides: Partial<Input<typeof ratingResult>> = {}) {
  return checked(
    ratingResult,
    {
      id: "rating-1",
      orderId: "order-1",
      stars: 4,
      comment: "Careful delivery",
      createdAt: "2026-09-07T00:00:00Z",
      ...overrides,
    },
    "rating",
  );
}

export function notification(overrides: Partial<Input<typeof notice>> = {}) {
  return checked(
    notice,
    {
      id: "notice-1",
      title: "Delivery update",
      body: "Your delivery status has changed.",
      isRead: false,
      createdAt: "2026-09-01T00:00:00Z",
      ...overrides,
    },
    "notification",
  );
}

export function preferences(overrides: Partial<Input<typeof preferencesSchema>> = {}) {
  return checked(
    preferencesSchema,
    {
      // The backend sends the opt-in email channel, off by default (d06bdd5).
      booking: { inApp: true, push: true, email: false },
      delivery: { inApp: true, push: true, email: false },
      account: { inApp: true, push: true, email: false },
      marketing: { inApp: false, push: false, email: false },
      ...overrides,
    },
    "notification preferences",
  );
}

/** The member's latest account deletion request, as GET /me/deletion-request returns it. */
export function deletionRequest(overrides: Partial<Input<typeof deletionRequestSchema>> = {}) {
  return checked(
    deletionRequestSchema,
    {
      id: "deletion-1",
      status: "pending",
      reason: null,
      requestedAt: "2026-11-10T02:00:00Z",
      decidedAt: null,
      decisionNote: null,
      ...overrides,
    },
    "deletion request",
  );
}

export function address(overrides: Partial<Input<typeof savedAddress>> = {}) {
  return checked(
    savedAddress,
    {
      id: "pickup-1",
      label: "Home",
      formattedAddress: "Test pickup address",
      latitude: 14.55,
      longitude: 121.02,
      addressType: "sender",
      placeId: "place-home",
      personName: "Pickup Contact",
      contactNumber: "09123456780",
      isDefault: true,
      notes: "Keep these saved notes",
      createdAt: "2026-09-01",
      ...overrides,
    },
    "saved address",
  );
}

export function settings(overrides: Partial<Input<typeof shippingSettings>> = {}) {
  return checked(
    shippingSettings,
    {
      deliveryFeePhp: 125,
      cutoffTime: "20:00",
      isPastCutoff: false,
      earliestBookablePickupDate: fixtureDay(1),
      coverageAreas: [{ name: "Test area", latitude: 14.55, longitude: 121.02, radiusKm: 10 }],
      ...overrides,
    },
    "settings",
  );
}

export function capacity(overrides: Partial<Input<typeof capacitySchema>> = {}) {
  return checked(
    capacitySchema,
    {
      date: fixtureDay(2),
      remainingCapacity: 10,
      totalCapacity: 100,
      usedCapacity: 90,
      source: "configured",
      ...overrides,
    },
    "capacity",
  );
}

export function bookingCreatedOf(overrides: Partial<Input<typeof bookingCreated>> = {}) {
  return checked(
    bookingCreated,
    {
      id: "order-new",
      referenceCode: "REF-NEW",
      currentStatus: "confirmed",
      deliveryFeeAmount: 125,
      codAmount: 0,
      totalCollectionAmount: 125,
      ...overrides,
    },
    "booking created",
  );
}

export function intradayCreatedOf(order: Input<typeof intradayCreated>["order"]) {
  return checked(intradayCreated, { order }, "same-day booking created");
}
