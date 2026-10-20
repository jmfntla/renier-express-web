// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { OrderTable } from "@/components/orders/order-table";
import { ParcelLines } from "@/components/orders/parcel-lines";
import { DeliveryEstimate } from "@/components/orders/delivery-estimate";
import { orderDetailOf, orderSummaryOf } from "../browser/support/factories";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("shows every status with the mobile label and its status role, and safe order links", () => {
  const roles = {
    delivered: ["Delivered", "success"],
    confirmed: ["Confirmed", "confirmed"],
    order_placed: ["Order placed", "pending"],
    batched: ["Batched", "progress"],
    assigned: ["Assigned", "progress"],
    picked_up: ["Picked up", "progress"],
    in_transit: ["In transit", "progress"],
    arrived_at_hub: ["Arrived at hub", "progress"],
    out_for_delivery: ["Out for delivery", "progress"],
    failed_attempt: ["Failed attempt", "warning"],
    rescheduled: ["Rescheduled", "warning"],
    returned_to_sender: ["Returned to sender", "error"],
    cancelled: ["Cancelled", "neutral"],
  };
  const orders = Object.keys(roles).map((status) =>
    orderSummaryOf({
      id: `${status}/id`,
      referenceCode: status,
      recipientName: `Recipient ${status}`,
      currentStatus: status,
    }),
  );
  render(<OrderTable orders={orders} />);
  expect(screen.getByRole("table", { name: "Orders" })).toBeTruthy();
  for (const [status, [label, role]] of Object.entries(roles)) {
    const link = screen.getByRole("link", { name: `Recipient ${status}` });
    expect(link.getAttribute("href")).toBe(`/member/bookings/${status}%2Fid`);
    const row = link.closest("tr")!;
    const chip = row.querySelector(".status-chip")!;
    expect(chip.textContent).toBe(label);
    expect(chip.getAttribute("data-role")).toBe(role);
  }
});
it("renders no invented parcel details and treats handling notes as text", () => {
  const { container, rerender } = render(<ParcelLines parcel={{}} />);
  expect(container.textContent).toBe("");
  rerender(
    <ParcelLines
      parcel={{
        itemLengthCm: 30,
        itemWidthCm: 20,
        itemHeightCm: 15,
        itemWeightKg: 2.5,
        isFragile: true,
        isPerishable: true,
        keepUpright: true,
        handlingNotes: "<script>alert(1)</script>",
      }}
    />,
  );
  expect(screen.getByText("30 × 20 × 15 cm · 2.5 kg")).toBeTruthy();
  expect(screen.getByText("Handling: Fragile, Perishable, Keep upright")).toBeTruthy();
  expect(screen.getByText("Handling notes: <script>alert(1)</script>")).toBeTruthy();
  expect(container.querySelector("script")).toBeNull();
});
it("shows calculated Philippine arrival, past warning and missing calculation fallback", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-13T06:10:00Z"));
  const order = orderDetailOf({
    currentStatus: "out_for_delivery",
    estimatedDeliveryMinutes: 45,
    etaComputedAt: "2026-10-13T06:00:00Z",
    etaSource: "xgboost",
  });
  const { rerender } = render(<DeliveryEstimate order={order} />);
  expect(screen.getByText("2:45 PM")).toBeTruthy();
  expect(screen.getByText(/Model estimate/)).toBeTruthy();
  expect(screen.queryByText(/expected time has passed/)).toBeNull();
  vi.setSystemTime(new Date("2026-10-13T07:00:00Z"));
  rerender(<DeliveryEstimate order={{ ...order, etaSource: "rule_based" }} />);
  expect(screen.getByText(/expected time has passed/)).toBeTruthy();
  expect(screen.getByText(/Standard estimate/)).toBeTruthy();
  rerender(<DeliveryEstimate order={{ ...order, etaComputedAt: null, etaSource: null }} />);
  expect(screen.getByText("About 45 minutes from when it was calculated")).toBeTruthy();
  expect(screen.getByText(/Calculation time unavailable/)).toBeTruthy();
});
