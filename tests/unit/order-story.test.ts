// The status block's words for every status (orders-and-booking.md §1.1, §4.2).
import { describe, expect, it } from "vitest";
import {
  arrivalFor,
  deadlineText,
  explanationFor,
  headingFor,
  sameDayOutcome,
} from "@/features/order-detail/order-story";
import { orderDetailOf, proof } from "../browser/support/factories";

const NOW = Date.parse("2026-10-20T02:00:00Z"); // Tue, Oct 20, 10:00 AM in Manila
const placed = { id: "h1", toStatus: "order_placed", createdAt: "2026-10-19T08:00:00Z" };
const collected = { id: "h2", toStatus: "picked_up", createdAt: "2026-10-21T01:14:00Z" };
const order = (overrides: Parameters<typeof orderDetailOf>[0] = {}) =>
  orderDetailOf({
    preferredPickupDate: "2026-10-22",
    preferredDeliveryDate: "2026-10-23",
    history: [placed],
    ...overrides,
  });

describe("status explanations", () => {
  it.each([
    ["order_placed", "We received your booking. Pickup on Thu, Oct 22. Delivery on Fri, Oct 23."],
    ["confirmed", "Pickup on Thu, Oct 22. Delivery on Fri, Oct 23."],
    ["batched", "Your parcel is on the pickup route for Thu, Oct 22."],
    ["assigned", "A rider is assigned to your pickup on Thu, Oct 22."],
    ["out_for_pickup", "The rider is on the way to collect your parcel. Have it ready."],
    ["in_transit", "Your parcel is on the way. Delivery is planned for Fri, Oct 23."],
    ["arrived_at_hub", "Your parcel is at the hub. Delivery is planned for Fri, Oct 23."],
    ["failed_attempt", "The rider couldn't deliver on Fri, Oct 23. Choose a new delivery date."],
    ["rescheduled", "Delivery moved to Fri, Oct 23."],
    [
      "returned_to_sender",
      "The parcel could not be delivered and is being returned to the sender.",
    ],
    ["cancelled", "This booking was cancelled."],
  ])("%s", (status, text) => {
    expect(explanationFor(order({ currentStatus: status }), NOW)).toBe(text);
  });
  it("says which leg a batched or assigned parcel is on, after pickup", () => {
    const after = { history: [placed, collected] };
    expect(explanationFor(order({ ...after, currentStatus: "batched" }), NOW)).toBe(
      "Your parcel is on the delivery route for Fri, Oct 23.",
    );
    expect(explanationFor(order({ ...after, currentStatus: "assigned" }), NOW)).toBe(
      "A rider is assigned to deliver on Fri, Oct 23.",
    );
  });
  it("adds the time window and the proof times", () => {
    expect(
      explanationFor(order({ currentStatus: "confirmed", timeWindowPreference: "morning" }), NOW),
    ).toBe("Pickup on Thu, Oct 22. Delivery on Fri, Oct 23, morning.");
    expect(
      explanationFor(
        order({
          currentStatus: "picked_up",
          pickupProof: proof({ capturedAt: "2026-10-21T01:14:00Z" }),
        }),
        NOW,
      ),
    ).toBe("The rider collected your parcel Oct 21, 9:14 AM. Delivery on Fri, Oct 23.");
    expect(
      explanationFor(
        order({ currentStatus: "delivered", pod: proof({ capturedAt: "2026-10-23T02:31:00Z" }) }),
        NOW,
      ),
    ).toBe("Delivered Oct 23, 10:31 AM.");
    expect(
      explanationFor(order({ currentStatus: "failed_attempt", failedAttemptCount: 2 }), NOW),
    ).toMatch(/Attempt 2\.$/);
  });
});

describe("same-day", () => {
  const waiting = order({
    currentStatus: "order_placed",
    intradayExpiresAt: "2026-10-20T02:10:00.000Z",
    pickupAddress: "12 Mabini St, Malolos",
  });
  it("waits for a rider with a deadline, then checks for the answer", () => {
    expect(headingFor(waiting)).toBe("Waiting for a rider");
    expect(explanationFor(waiting, NOW)).toBe(
      "We asked a nearby rider to collect your parcel today from 12 Mabini St, Malolos.",
    );
    expect(deadlineText(waiting, NOW)?.text).toBe("The rider has until 10:10 AM to accept");
    expect(deadlineText(waiting, NOW + 20 * 60_000)?.text).toBe("Checking for the rider's answer…");
  });
  it("reads the outcome from the history", () => {
    const remark = (remarks: string) =>
      order({
        history: [{ id: "x", toStatus: "confirmed", createdAt: "2026-10-20T02:05:00Z", remarks }],
      });
    expect(sameDayOutcome(remark("Intra-day insertion accepted by rider"))).toBe("accepted");
    expect(sameDayOutcome(remark("Intra-day insertion timed out after 10 minutes"))).toBe("moved");
    expect(sameDayOutcome(order())).toBeUndefined();
  });
});

describe("out for delivery", () => {
  it("leads with the arrival time, says when it is late, and has a fallback", () => {
    const moving = order({
      currentStatus: "out_for_delivery",
      estimatedDeliveryMinutes: 25,
      etaComputedAt: "2026-10-20T02:00:00Z",
    });
    expect(arrivalFor(moving, NOW)).toEqual({
      caption: "Arriving around",
      value: "10:25 AM",
      late: false,
    });
    expect(arrivalFor(moving, NOW + 3_600_000)).toEqual({
      caption: "Expected around 10:25 AM",
      value: "Running late",
      late: true,
    });
    expect(arrivalFor(order({ currentStatus: "out_for_delivery" }), NOW).value).toBe("Today");
  });
});

it.each([null, undefined, "invalid"])(
  "shows rounded ETA minutes without a valid calculation time (%s)",
  (etaComputedAt) => {
    expect(arrivalFor(order({ estimatedDeliveryMinutes: 12.6, etaComputedAt }), NOW)).toEqual({
      caption: "Out for delivery",
      value: "~13 min",
      late: false,
    });
  },
);
it("keeps a zero-minute ETA without a timestamp", () => {
  expect(arrivalFor(order({ estimatedDeliveryMinutes: 0, etaComputedAt: null }), NOW).value).toBe(
    "~0 min",
  );
});
