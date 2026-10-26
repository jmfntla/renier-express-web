// The website's one date convention, status label map, order facts and Home
// grouping (docs/ui-structure/orders-and-booking.md §1.1, §1.2, §2.1).
import { describe, expect, it } from "vitest";
import {
  addDays,
  clockTime,
  dataAge,
  longDate,
  manilaToday,
  money,
  relativeTimestamp,
  shortDate,
  timestamp,
} from "@/lib/format";
import {
  historyLabel,
  paymentStatusLabel,
  statusLabel,
  statusRole,
  timeWindowLabel,
} from "@/lib/api/order-status";
import { attentionFact, orderFact, orderMeta } from "@/lib/api/order-facts";
import { groupHomeOrders } from "@/features/home/home-groups";
import { orderSummaryOf } from "../browser/support/factories";

const NOW = Date.parse("2026-10-20T02:00:00Z"); // Tue, Oct 20, 10:00 AM in Manila

describe("date, time and money", () => {
  it("formats in Philippine time whatever the browser zone", () => {
    expect(manilaToday(Date.parse("2026-10-20T17:30:00Z"))).toBe("2026-10-21");
    expect(clockTime("2026-10-20T02:25:00Z")).toBe("10:25 AM");
    expect(timestamp("2026-10-02T02:25:00Z", NOW)).toBe("Oct 2, 10:25 AM");
    expect(timestamp("2027-01-02T02:25:00Z", NOW)).toBe("Jan 2, 2027, 10:25 AM");
  });
  it("shows calendar days without shifting them, with the year only when it differs", () => {
    expect(shortDate("2026-10-02", NOW)).toBe("Oct 2");
    expect(shortDate("2027-10-02", NOW)).toBe("Oct 2, 2027");
    expect(longDate("2026-10-02", NOW)).toBe("Fri, Oct 2");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("uses one pattern for the inbox: Today, Yesterday, then the date", () => {
    expect(relativeTimestamp("2026-10-20T01:12:00Z", NOW)).toBe("Today, 9:12 AM");
    expect(relativeTimestamp("2026-10-19T03:05:00Z", NOW)).toBe("Yesterday, 11:05 AM");
    expect(relativeTimestamp("2026-10-01T08:10:00Z", NOW)).toBe("Oct 1, 4:10 PM");
  });
  it("says how old live data is", () => {
    expect(dataAge(NOW - 20_000, NOW)).toBe("just now");
    expect(dataAge(NOW - 120_000, NOW)).toBe("2 min ago");
  });
  it("shows pesos with two decimals", () => {
    expect(money(1250)).toBe("₱1,250.00");
  });
  it("never shows an ISO string for an unreadable value", () => {
    expect(shortDate("not a date")).toBe("Date unavailable");
    expect(clockTime("not a time")).toBe("Time unavailable");
  });
});

describe("status label map", () => {
  it("uses mobile's words in sentence case and the mobile colour roles", () => {
    expect(statusLabel("out_for_delivery")).toBe("Out for delivery");
    expect(statusLabel("arrived_at_hub")).toBe("Arrived at hub");
    expect(statusRole("out_for_delivery")).toBe("progress");
    expect(statusRole("failed_attempt")).toBe("warning");
    expect(statusRole("returned_to_sender")).toBe("error");
    expect(statusRole("cancelled")).toBe("neutral");
    expect(statusRole("order_placed")).toBe("pending");
    expect(statusLabel("some_new_status")).toBe("Some new status");
    expect(statusRole("some_new_status")).toBe("progress");
  });
  it("names the batched and assigned phase from the history", () => {
    const placed = { toStatus: "order_placed", createdAt: "2026-10-01T00:00:00Z" };
    const collected = { toStatus: "picked_up", createdAt: "2026-10-02T00:00:00Z" };
    expect(historyLabel("batched", [placed])).toBe("Batched (pickup)");
    expect(historyLabel("assigned", [placed, collected])).toBe("Assigned (delivery)");
    expect(historyLabel("in_transit", [placed])).toBe("In transit");
  });
  it("labels time windows and payment states", () => {
    expect(timeWindowLabel("morning")).toBe("Morning");
    expect(timeWindowLabel(null)).toBe("Any time");
    expect(paymentStatusLabel("paid")).toBe("Paid");
    expect(paymentStatusLabel(undefined)).toBe("Not recorded yet");
  });
});

describe("order facts", () => {
  it("leads with what matters now", () => {
    const moving = orderSummaryOf({
      currentStatus: "out_for_delivery",
      estimatedDeliveryMinutes: 25,
      etaComputedAt: "2026-10-20T02:00:00Z",
    });
    expect(orderFact(moving, NOW)).toBe("Arriving around 10:25 AM");
    expect(orderFact(moving, NOW + 3_600_000)).toBe("Running late");
    expect(orderFact(orderSummaryOf({ currentStatus: "out_for_delivery" }), NOW)).toBe(
      "Out for delivery today",
    );
    expect(
      orderFact(
        orderSummaryOf({ currentStatus: "confirmed", preferredDeliveryDate: "2026-10-23" }),
        NOW,
      ),
    ).toBe("Delivery Fri, Oct 23");
    expect(
      orderFact(
        orderSummaryOf({ currentStatus: "confirmed", preferredDeliveryDate: "2026-10-21" }),
        NOW,
      ),
    ).toBe("Delivery tomorrow");
    expect(
      orderFact(
        orderSummaryOf({ currentStatus: "delivered", updatedAt: "2026-09-30T05:00:00Z" }),
        NOW,
      ),
    ).toBe("Delivered Sep 30");
    const waiting = orderSummaryOf({
      currentStatus: "order_placed",
      intradayExpiresAt: "2026-10-20T02:10:00Z",
    });
    expect(orderFact(waiting, NOW)).toBe("Waiting for a rider. Answer by 10:10 AM.");
    const failed = orderSummaryOf({
      currentStatus: "failed_attempt",
      preferredDeliveryDate: "2026-10-02",
    });
    expect(attentionFact(failed, NOW)).toBe("Delivery failed on Oct 2. Choose a new date.");
  });
  it("shows the pickup address while the parcel is being collected", () => {
    const pickup = orderSummaryOf({
      currentStatus: "out_for_pickup",
      referenceCode: "REF-1047",
      pickupAddress: "12 Mabini St",
    });
    expect(orderMeta(pickup)).toBe("REF-1047 · Pickup at 12 Mabini St");
  });
});

describe("Home groups", () => {
  const order = (id: string, currentStatus: string, extra = {}) =>
    orderSummaryOf({ id, referenceCode: id, currentStatus, ...extra });
  it("ranks attention, keeps each order in one group and leads with the order on the way", () => {
    const groups = groupHomeOrders(
      [
        order("pickup", "out_for_pickup"),
        order("late", "out_for_delivery", {
          estimatedDeliveryMinutes: 5,
          etaComputedAt: "2026-10-20T01:00:00Z",
        }),
        order("soon", "out_for_delivery", {
          estimatedDeliveryMinutes: 90,
          etaComputedAt: "2026-10-20T01:00:00Z",
        }),
        order("failed", "failed_attempt"),
        order("waiting", "order_placed", { intradayExpiresAt: "2026-10-20T02:05:00Z" }),
        order("placed", "order_placed"),
        order("confirmed", "confirmed", { preferredDeliveryDate: "2026-10-05" }),
        order("done", "delivered", { updatedAt: "2026-10-18T00:00:00Z" }),
        order("older", "cancelled", { updatedAt: "2026-10-10T00:00:00Z" }),
      ],
      NOW,
    );
    expect(groups.lead?.id).toBe("late");
    expect(groups.attention.map((o) => o.id)).toEqual(["failed", "soon", "waiting", "pickup"]);
    // Ongoing is by delivery date: "placed" delivers Oct 2, "confirmed" Oct 5.
    expect(groups.ongoing.map((o) => o.id)).toEqual(["placed", "confirmed"]);
    expect(groups.recent.map((o) => o.id)).toEqual(["done", "older"]);
    expect(groups.attentionTotal).toBe(5);
  });
  it("shows at most five attention items and counts the rest", () => {
    const many = Array.from({ length: 7 }, (_, index) => order(`f${index}`, "failed_attempt"));
    const groups = groupHomeOrders(many, NOW);
    expect(groups.attention).toHaveLength(5);
    expect(groups.moreAttention).toBe(2);
  });
});
