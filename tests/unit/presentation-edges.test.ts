// Edge cases of the date convention, order facts, Home grouping and order
// rules: unreadable values, other years, and statuses each branch handles.
import { describe, expect, it } from "vitest";
import {
  addDays,
  dataAge,
  daysFromToday,
  longDate,
  manilaToday,
  mobileNumber,
  relativeTimestamp,
  shortDate,
  timestamp,
} from "@/lib/format";
import { attentionFact, orderFact, orderMeta } from "@/lib/api/order-facts";
import { dropoffPoint, estimatedArrival } from "@/lib/api/order-rules";
import {
  canCancel,
  canReschedule,
  orderStatusTone,
  philippineToday,
  projectedPickupDate,
} from "@/lib/api/order-actions";
import { recordedTime } from "@/lib/api/order-evidence";
import { attentionRank, groupHomeOrders, isLate } from "@/features/home/home-groups";
import { orderSummaryOf } from "../browser/support/factories";

const NOW = Date.parse("2026-10-20T02:00:00Z"); // Tue, Oct 20, 10:00 AM in Manila

describe("date edge cases", () => {
  it("falls back to now for an unreadable clock and keeps an unreadable day as given", () => {
    expect(manilaToday("not a date")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(addDays("someday", 3)).toBe("someday");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("adds the year for another year and reads timestamps as Manila days", () => {
    expect(shortDate("2027-01-05", NOW)).toBe("Jan 5, 2027");
    expect(longDate("2027-01-05", NOW)).toBe("Tue, Jan 5, 2027");
    // 4:30 PM UTC on Oct 20 is already Oct 21 in Manila.
    expect(shortDate("2026-10-20T16:30:00Z", NOW)).toBe("Oct 21");
    expect(longDate("2026-10-20T16:30:00Z", NOW)).toBe("Wed, Oct 21");
    expect(longDate("unknown", NOW)).toBe("Date unavailable");
    expect(shortDate("2026-02-30", NOW)).toBe("Date unavailable");
    expect(addDays("2026-13-01", 1)).toBe("2026-13-01");
    // An unreadable time keeps the written calendar day.
    expect(shortDate("2026-10-20Tlater", NOW)).toBe("Oct 20");
  });
  it("labels yesterday and older inbox times, and unreadable ones", () => {
    expect(relativeTimestamp("2026-10-19T03:05:00Z", NOW)).toBe("Yesterday, 11:05 AM");
    expect(relativeTimestamp("2026-10-01T08:10:00Z", NOW)).toBe("Oct 1, 4:10 PM");
    expect(relativeTimestamp("garbage", NOW)).toBe("Time unavailable");
    expect(timestamp("garbage", NOW)).toBe("Time unavailable");
  });
  it("says how old data is in minutes, then as a timestamp", () => {
    expect(dataAge(NOW - 5 * 60_000, NOW)).toBe("5 min ago");
    expect(dataAge(NOW - 2 * 3_600_000, NOW)).toBe("Oct 20, 8:00 AM");
    expect(dataAge(NOW, "garbage")).toBe("Time unavailable");
  });
  it("counts whole days from today in Manila", () => {
    expect(daysFromToday("2026-10-23", NOW)).toBe(3);
    expect(daysFromToday("2026-10-18T20:00:00Z", NOW)).toBe(-1);
    expect(daysFromToday("soon", NOW)).toBeUndefined();
  });
  it("groups a mobile number and leaves other values as given", () => {
    expect(mobileNumber("0917-555-0198")).toBe("0917 555 0198");
    expect(mobileNumber("+63 917 555 0198")).toBe("+63 917 555 0198");
  });
});

describe("order fact edge cases", () => {
  it("states pickup, failed, cancelled and returned orders", () => {
    expect(orderFact(orderSummaryOf({ currentStatus: "failed_attempt" }), NOW)).toBe(
      "Choose a new delivery date",
    );
    expect(orderFact(orderSummaryOf({ currentStatus: "out_for_pickup" }), NOW)).toBe(
      "Pickup today",
    );
    expect(
      orderFact(
        orderSummaryOf({ currentStatus: "cancelled", updatedAt: "2026-10-12T05:00:00Z" }),
        NOW,
      ),
    ).toBe("Cancelled Oct 12");
    expect(
      orderFact(
        orderSummaryOf({ currentStatus: "returned_to_sender", updatedAt: "2026-10-11T05:00:00Z" }),
        NOW,
      ),
    ).toBe("Returned Oct 11");
  });
  it("says today for a delivery due today and ignores an expired same-day wait", () => {
    expect(
      orderFact(
        orderSummaryOf({ currentStatus: "confirmed", preferredDeliveryDate: "2026-10-20" }),
        NOW,
      ),
    ).toBe("Delivery today");
    expect(
      orderFact(
        orderSummaryOf({
          currentStatus: "order_placed",
          preferredDeliveryDate: "2026-10-23",
          intradayExpiresAt: "2026-10-20T01:50:00Z",
        }),
        NOW,
      ),
    ).toBe("Delivery Fri, Oct 23");
  });
  it("gives attention cards the longer line", () => {
    expect(attentionFact(orderSummaryOf({ currentStatus: "out_for_pickup" }), NOW)).toBe(
      "The rider is on the way. Have the parcel ready.",
    );
    expect(attentionFact(orderSummaryOf({ currentStatus: "out_for_delivery" }), NOW)).toBe(
      "Out for delivery today",
    );
    expect(
      attentionFact(
        orderSummaryOf({ currentStatus: "confirmed", preferredDeliveryDate: "2026-10-21" }),
        NOW,
      ),
    ).toBe("Delivery tomorrow");
    expect(orderMeta(orderSummaryOf({ referenceCode: "REF-2", dropoffAddress: "789 EDSA" }))).toBe(
      "REF-2 · 789 EDSA",
    );
  });
});

describe("order location and estimate", () => {
  it("has no delivery point for a missing or 0,0 location", () => {
    expect(dropoffPoint({ dropoffLatitude: 14.6, dropoffLongitude: 121 })).toEqual({
      lat: 14.6,
      lng: 121,
    });
    expect(dropoffPoint({ dropoffLatitude: 0, dropoffLongitude: 0 })).toBeUndefined();
    expect(dropoffPoint({ dropoffLatitude: null, dropoffLongitude: 121 })).toBeUndefined();
    expect(dropoffPoint({ dropoffLatitude: 14.6, dropoffLongitude: undefined })).toBeUndefined();
  });
  it("has no estimate without minutes or a readable calculation time", () => {
    expect(
      estimatedArrival({ estimatedDeliveryMinutes: 20, etaComputedAt: "garbage" }, NOW),
    ).toBeUndefined();
    expect(
      estimatedArrival({ estimatedDeliveryMinutes: null, etaComputedAt: "2026-10-20T02:00:00Z" }),
    ).toBeUndefined();
  });
});

describe("order rules", () => {
  it("follows published Terms for cancel and keeps backend reschedule statuses", () => {
    expect(canCancel("assigned")).toBe(false);
    expect(canCancel("out_for_pickup")).toBe(false);
    expect(canReschedule("failed_attempt")).toBe(true);
    expect(canReschedule("order_placed")).toBe(false);
  });
  it("keeps the pickup once collected, otherwise moves it between today and delivery", () => {
    expect(
      projectedPickupDate("in_transit", "2026-10-01T00:00:00Z", "2026-10-25", "2026-10-20"),
    ).toBe("2026-10-01");
    expect(projectedPickupDate("confirmed", "2026-10-01", "2026-10-25", "2026-10-20")).toBe(
      "2026-10-20",
    );
    expect(projectedPickupDate("confirmed", "2026-10-22", "2026-10-25", "2026-10-20")).toBe(
      "2026-10-22",
    );
    expect(philippineToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("uses the mobile status palette, with in progress for statuses on the way", () => {
    expect(orderStatusTone("delivered")).toBe("status-success");
    expect(orderStatusTone("in_transit")).toBe("status-progress");
  });
  it("says when a tracking time cannot be read", () => {
    expect(recordedTime("garbage")).toBe("Time unavailable");
    expect(recordedTime("2026-10-20T02:00:00Z")).toContain("10:00");
  });
});

describe("Home grouping edge cases", () => {
  const order = (id: string, currentStatus: string, extra = {}) =>
    orderSummaryOf({ id, referenceCode: id, currentStatus, ...extra });
  it("ranks only orders that need the member", () => {
    expect(attentionRank(order("a", "confirmed"), NOW)).toBeUndefined();
    expect(attentionRank(order("b", "order_placed"), NOW)).toBeUndefined();
    expect(attentionRank(order("c", "out_for_pickup"), NOW)).toBe(4);
  });
  it("puts orders on the way without a readable estimate after those with one", () => {
    const groups = groupHomeOrders(
      [
        order("unknown", "out_for_delivery"),
        order("garbled", "out_for_delivery", {
          estimatedDeliveryMinutes: 10,
          etaComputedAt: "garbage",
        }),
        order("known", "out_for_delivery", {
          estimatedDeliveryMinutes: 10,
          etaComputedAt: "2026-10-20T01:55:00Z",
        }),
      ],
      NOW,
    );
    expect(groups.lead?.id).toBe("known");
    expect(groups.attention.map((o) => o.id)).toEqual(["unknown", "garbled"]);
  });
  it("orders same-day waits by deadline and pickups by pickup date", () => {
    const groups = groupHomeOrders(
      [
        order("later", "order_placed", { intradayExpiresAt: "2026-10-20T02:09:00Z" }),
        order("sooner", "order_placed", { intradayExpiresAt: "2026-10-20T02:04:00Z" }),
        order("p2", "out_for_pickup", { preferredPickupDate: "2026-10-21" }),
        order("p1", "out_for_pickup", { preferredPickupDate: "2026-10-20" }),
      ],
      NOW,
    );
    expect(groups.attention.map((o) => o.id)).toEqual(["sooner", "later", "p1", "p2"]);
    expect(groups.lead).toBeUndefined();
  });
  it("sorts ongoing orders on the same day newest first and finished ones by last change", () => {
    const groups = groupHomeOrders(
      [
        order("old", "confirmed", {
          preferredDeliveryDate: "2026-10-22",
          createdAt: "2026-10-01T00:00:00Z",
        }),
        order("new", "confirmed", {
          preferredDeliveryDate: "2026-10-22",
          createdAt: "2026-10-05T00:00:00Z",
        }),
        order("created-only", "delivered", {
          updatedAt: undefined,
          createdAt: "2026-10-19T00:00:00Z",
        }),
        order("updated", "delivered", { updatedAt: "2026-10-18T00:00:00Z" }),
      ],
      NOW,
    );
    expect(groups.ongoing.map((o) => o.id)).toEqual(["new", "old"]);
    expect(groups.recent.map((o) => o.id)).toEqual(["created-only", "updated"]);
  });
  it("says the lead is late once its estimate has passed", () => {
    const lead = order("late", "out_for_delivery", {
      estimatedDeliveryMinutes: 5,
      etaComputedAt: "2026-10-20T01:00:00Z",
    });
    expect(isLate(lead, NOW)).toBe(true);
    expect(isLate(order("x", "out_for_delivery"), NOW)).toBe(false);
    expect(isLate(lead)).toBe(true);
    expect(groupHomeOrders([]).attentionTotal).toBe(0);
  });
});
