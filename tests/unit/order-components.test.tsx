// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrderTable } from "@/components/orders/order-table";
import { ParcelLines } from "@/components/orders/parcel-lines";
import { DeliveryEstimate } from "@/components/orders/delivery-estimate";
import { orderDetailOf, orderSummaryOf } from "../browser/support/factories";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("renders every status with the brand palette, labelled scroll area and safe order links", async () => {
  const tones = {
    delivered: "success",
    confirmed: "confirmed",
    order_placed: "pending",
    batched: "progress",
    assigned: "progress",
    picked_up: "progress",
    in_transit: "progress",
    arrived_at_hub: "progress",
    out_for_delivery: "progress",
    failed_attempt: "warning",
    rescheduled: "warning",
    returned_to_sender: "error",
    cancelled: "neutral",
  };
  const orders = Object.keys(tones).map((status) =>
    orderSummaryOf({ id: `${status}/id`, referenceCode: status, currentStatus: status }),
  );
  render(<OrderTable orders={orders} label="Your deliveries" />);
  expect(screen.getByRole("table", { name: "Your deliveries" })).toBeTruthy();
  const user = userEvent.setup();
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole("group", { name: "Your deliveries: scrollable table" }),
  );
  for (const [status, tone] of Object.entries(tones)) {
    const link = screen.getByRole("link", { name: status });
    expect(link.getAttribute("href")).toBe(`/member/bookings/${status}%2Fid`);
    const badge = screen.getByText(status.replaceAll("_", " "), { selector: "span.status-badge" });
    expect(badge.classList.contains(`status-${tone}`)).toBe(true);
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
