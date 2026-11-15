// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RateDelivery } from "@/features/order-detail/rate-delivery";
import { RescheduleBooking } from "@/features/order-detail/reschedule-booking";
import { EditContacts } from "@/features/order-detail/edit-contacts";
import { orderDetailOf } from "../browser/support/factories";
const guard = vi.hoisted(() => vi.fn(() => vi.fn()));
vi.mock("@/components/layout/unsaved-changes", () => ({ useUnsavedChanges: guard }));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => ({ id: "member" }) }));
vi.mock("@/features/order-detail/use-order-write", () => ({
  useOrderWrite: () => ({ busy: false, error: "", setError: vi.fn(), run: vi.fn() }),
}));
vi.mock("@/lib/api/client", () => ({ api: vi.fn(async () => ({ remainingCapacity: 10 })) }));
afterEach(cleanup);
it("rating compares both stars and comment with the empty form", () => {
  render(
    <RateDelivery
      order={orderDetailOf({ currentStatus: "delivered", canRate: true })}
      disabled={false}
      focusOnLoad={false}
    />,
  );
  expect(guard).toHaveBeenLastCalledWith(false);
  const comment = screen.getByLabelText("Comment (optional)");
  fireEvent.change(comment, { target: { value: "Careful delivery" } });
  expect(guard).toHaveBeenLastCalledWith(true);
  fireEvent.change(comment, { target: { value: "" } });
  expect(guard).toHaveBeenLastCalledWith(false);
  fireEvent.click(screen.getByLabelText("4 of 5 stars"));
  expect(guard).toHaveBeenLastCalledWith(true);
});
function dialogs() {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
}
it("rescheduling guards a changed date while open; its own Keep current dates is clean", () => {
  dialogs();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RescheduleBooking
        order={orderDetailOf()}
        disabled={false}
        openOnLoad={false}
        onDone={vi.fn()}
        onProblem={vi.fn()}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Reschedule" }));
  expect(guard).toHaveBeenLastCalledWith(false);
  const date = screen.getByLabelText("Delivery date");
  const initial = (date as HTMLInputElement).value;
  fireEvent.change(date, { target: { value: "2099-11-10" } });
  expect(guard).toHaveBeenLastCalledWith(true);
  fireEvent.change(date, { target: { value: initial } });
  expect(guard).toHaveBeenLastCalledWith(false);
  fireEvent.change(date, { target: { value: "2099-11-10" } });
  fireEvent.click(screen.getByRole("button", { name: "Keep current dates" }));
  expect(guard).toHaveBeenLastCalledWith(false);
  client.clear();
});
it("editing contacts guards a changed field while open; Keep current details is clean", () => {
  dialogs();
  render(
    <EditContacts order={orderDetailOf()} disabled={false} onDone={vi.fn()} onProblem={vi.fn()} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit contact details" }));
  expect(guard).toHaveBeenLastCalledWith(false);
  const name = screen.getAllByLabelText("Name")[1]!;
  fireEvent.change(name, { target: { value: "Ana Cruz" } });
  expect(guard).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole("button", { name: "Keep current details" }));
  expect(guard).toHaveBeenLastCalledWith(false);
});
