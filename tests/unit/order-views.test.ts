import { describe, expect, it } from "vitest";
import { isClosedOrder, matchesOrderView, orderView } from "@/lib/api/order-rules";

describe("order grouping without a backend status filter", () => {
  it.each([
    ["order_placed", "active"],
    ["confirmed", "active"],
    ["out_for_delivery", "active"],
    ["failed_attempt", "active"],
    ["rescheduled", "active"],
    ["delivered", "delivered"],
    ["cancelled", "cancelled"],
    ["returned_to_sender", "all-only"],
  ])("puts %s in %s", (status, expected) => {
    expect(matchesOrderView(status, "all")).toBe(true);
    expect(matchesOrderView(status, "active")).toBe(expected === "active");
    expect(matchesOrderView(status, "delivered")).toBe(expected === "delivered");
    expect(matchesOrderView(status, "cancelled")).toBe(expected === "cancelled");
    expect(isClosedOrder(status)).toBe(expected !== "active");
  });

  it("falls back to all orders for an unknown view", () => {
    expect(orderView("active")).toBe("active");
    expect(orderView("needs-attention")).toBe("all");
    expect(orderView(null)).toBe("all");
  });
});
