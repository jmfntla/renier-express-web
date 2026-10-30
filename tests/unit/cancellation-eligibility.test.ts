import { expect, it } from "vitest";
import { canCancel, cancelClosedByBatch, canReschedule } from "@/lib/api/order-actions";

it.each([
  ["order_placed", true, false, false],
  ["confirmed", true, false, true],
  ["batched", false, true, true],
  ["assigned", false, true, true],
  ["out_for_pickup", false, false, false],
  ["picked_up", false, false, false],
  ["in_transit", false, false, false],
  ["arrived_at_hub", false, false, false],
  ["out_for_delivery", false, false, false],
  ["delivered", false, false, false],
  ["failed_attempt", false, false, true],
  ["cancelled", false, false, false],
  ["returned_to_sender", false, false, false],
])(
  "applies cancellation Terms and unchanged reschedule eligibility to %s",
  (status, cancel, closed, reschedule) => {
    expect(canCancel(status as string)).toBe(cancel);
    expect(cancelClosedByBatch(status as string)).toBe(closed);
    expect(canReschedule(status as string)).toBe(reschedule);
  },
);
