// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { StatusBlock } from "@/features/order-detail/status-block";
import { orderDetailOf } from "../browser/support/factories";

vi.mock("@/features/order-detail/cancel-booking", () => ({
  CancelBooking: () => <button>Cancel booking</button>,
}));
vi.mock("@/features/order-detail/reschedule-booking", () => ({
  RescheduleBooking: () => <button>Reschedule</button>,
}));
vi.mock("@/features/order-detail/edit-contacts", () => ({
  EditContacts: () => <button>Edit contact details</button>,
}));
afterEach(cleanup);

it.each(["batched", "assigned"])(
  "shows the exact support note after the edit actions for %s",
  (status) => {
    render(
      <StatusBlock
        order={orderDetailOf({ currentStatus: status })}
        now={Date.now()}
        headingRef={createRef()}
        online={false}
        action={null}
        onDone={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
    const link = screen.getByRole("link", { name: "Contact support" });
    expect(link.getAttribute("href")).toBe("/contact-support");
    expect(link.parentElement?.textContent).toBe(
      "This booking can no longer be cancelled because it is assigned to a batch. Contact support",
    );
    expect(link.parentElement?.className).toBe("muted type-small");
    expect(link.parentElement?.previousElementSibling?.textContent).toBe("Edit contact details");
    expect(screen.getByText("You're offline.")).toBeTruthy();
  },
);

it.each([
  "picked_up",
  "in_transit",
  "arrived_at_hub",
  "out_for_delivery",
  "delivered",
  "failed_attempt",
  "cancelled",
])("does not show the batch cancellation note for %s", (status) => {
  render(
    <StatusBlock
      order={orderDetailOf({ currentStatus: status })}
      now={Date.now()}
      headingRef={createRef()}
      online
      action={null}
      onDone={vi.fn()}
    />,
  );
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Contact support" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Book a delivery" }) !== null).toBe(
    status === "cancelled",
  );
});
