// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { OrderTable } from "@/components/orders/order-table";
import { OrderSummary, RouteInfo } from "@/features/order-detail/order-facts-blocks";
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
it("shows only declared parcel details and treats handling notes as text", () => {
  const { container, rerender } = render(<RouteInfo order={orderDetailOf()} />);
  expect(screen.queryByText("Size and weight")).toBeNull();
  expect(screen.queryByText("Handling")).toBeNull();
  rerender(
    <RouteInfo
      order={orderDetailOf({
        itemLengthCm: 30,
        itemWidthCm: 20,
        itemHeightCm: 15,
        itemWeightKg: 2.5,
        isFragile: true,
        isPerishable: true,
        keepUpright: true,
        handlingNotes: "<script>alert(1)</script>",
      })}
    />,
  );
  expect(screen.getByText("30 × 20 × 15 cm · 2.5 kg")).toBeTruthy();
  expect(
    screen.getByText("Fragile · Perishable · Keep upright · <script>alert(1)</script>"),
  ).toBeTruthy();
  expect(container.querySelector("script")).toBeNull();
});
it("summarises payment as the app does: the fee is always due, cash on delivery adds the item", () => {
  const { rerender } = render(
    <OrderSummary
      order={orderDetailOf({
        paymentOnDelivery: false,
        deliveryFeeAmount: 125,
        totalCollectionAmount: 125,
      })}
    />,
  );
  const value = (term: string) => screen.getByText(term).nextElementSibling?.textContent;
  expect(value("Cash on delivery")).toBe("No");
  expect(value("Flat delivery fee")).toBe("₱125.00");
  expect(value("Recipient total due")).toBe("₱125.00");
  expect(value("Payment")).toBe("Not recorded yet");
  expect(screen.queryByText("Item amount to collect")).toBeNull();
  rerender(
    <OrderSummary
      order={orderDetailOf({
        paymentOnDelivery: true,
        codAmount: 500,
        deliveryFeeAmount: 150,
        totalCollectionAmount: 650,
        paymentStatus: "paid",
        pickupStop: { contactName: "Ana Cruz", contactNumber: "09170000000" },
      })}
    />,
  );
  expect(value("Cash on delivery")).toBe("Yes");
  expect(value("Item amount to collect")).toBe("₱500.00");
  expect(value("Flat delivery fee")).toBe("₱150.00");
  expect(value("Recipient total due")).toBe("₱650.00");
  expect(screen.getByText("Sender: Ana Cruz")).toBeTruthy();
});
