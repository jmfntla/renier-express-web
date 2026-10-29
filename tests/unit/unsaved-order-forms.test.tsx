// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RateDelivery } from "@/features/order-detail/rate-delivery";
import { RescheduleDelivery } from "@/features/order-detail/reschedule-delivery";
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
it("rescheduling guards a changed date while open; its own Cancel is clean", () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RescheduleDelivery
        order={orderDetailOf()}
        primary={false}
        disabled={false}
        openOnLoad={false}
        onDone={vi.fn()}
        onProblem={vi.fn()}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Change date" }));
  expect(guard).toHaveBeenLastCalledWith(false);
  const date = screen.getByLabelText("New delivery date");
  const initial = (date as HTMLInputElement).value;
  fireEvent.change(date, { target: { value: "2030-11-10" } });
  expect(guard).toHaveBeenLastCalledWith(true);
  fireEvent.change(date, { target: { value: initial } });
  expect(guard).toHaveBeenLastCalledWith(false);
  fireEvent.change(date, { target: { value: "2030-11-10" } });
  fireEvent.click(screen.getByRole("button", { name: "Keep current date" }));
  expect(guard).toHaveBeenLastCalledWith(false);
  client.clear();
});
