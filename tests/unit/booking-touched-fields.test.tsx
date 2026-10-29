// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTouchedFields } from "@/features/booking/use-touched-fields";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("PointerEvent", MouseEvent);
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("filters untouched errors, retains server errors, and exposes all errors after submit", () => {
  const { result } = renderHook(useTouchedFields);
  const live = { lengthCm: "Too long", weightKg: "Too heavy" };
  const extra = { deliveryDate: "Fully booked" };
  act(() => result.current.onBlur("lengthCm", "  "));
  expect(result.current.visibleErrors(live, false, extra)).toEqual(extra);
  act(() => result.current.onBlur("lengthCm", "130"));
  act(() => result.current.onBlur("lengthCm", "130"));
  expect(result.current.visibleErrors(live, false, extra)).toEqual({
    lengthCm: "Too long",
    ...extra,
  });
  expect(result.current.visibleErrors({}, false, {})).toEqual({});
  expect(result.current.visibleErrors(live, true, extra)).toEqual({ ...live, ...extra });
  act(() => result.current.onBlur("dropoff", { formattedAddress: "Chosen address" }));
  expect(result.current.visibleErrors({ dropoff: "Outside coverage" }, false, {})).toEqual({
    dropoff: "Outside coverage",
  });
  expect(
    result.current.visibleErrors({ deliveryDate: "Choose another date" }, true, extra),
  ).toEqual(extra);
});

function PressFields() {
  const { onBlur, visibleErrors, submitPressHandlers } = useTouchedFields();
  const errors = visibleErrors({ weightKg: "Too heavy" }, false, {});
  return (
    <>
      <input
        aria-label="Weight"
        defaultValue="101"
        aria-invalid={Boolean(errors.weightKg)}
        onBlur={(event) => onBlur("weightKg", event.target.value)}
      />
      <button {...submitPressHandlers}>Book delivery</button>
    </>
  );
}

it("defers a submit-press blur until after pointerup and click", () => {
  render(<PressFields />);
  const weight = screen.getByRole("textbox", { name: "Weight" });
  const submit = screen.getByRole("button", { name: "Book delivery" });
  fireEvent.pointerDown(submit);
  fireEvent.blur(weight);
  expect(weight.getAttribute("aria-invalid")).toBe("false");
  fireEvent.pointerUp(submit);
  expect(weight.getAttribute("aria-invalid")).toBe("false");
  fireEvent.click(submit);
  expect(weight.getAttribute("aria-invalid")).toBe("false");
  act(() => vi.runOnlyPendingTimers());
  expect(weight.getAttribute("aria-invalid")).toBe("true");
});

it("validates a normal non-empty blur immediately", () => {
  render(<PressFields />);
  const weight = screen.getByRole("textbox", { name: "Weight" });
  fireEvent.blur(weight);
  expect(weight.getAttribute("aria-invalid")).toBe("true");
});

it.each(["pointerup", "pointercancel"])(
  "validates skipped blur after a cancelled press ends with window %s",
  (event) => {
    render(<PressFields />);
    const weight = screen.getByRole("textbox", { name: "Weight" });
    fireEvent.pointerDown(screen.getByRole("button", { name: "Book delivery" }));
    fireEvent.blur(weight);
    expect(weight.getAttribute("aria-invalid")).toBe("false");
    fireEvent(window, new Event(event));
    expect(weight.getAttribute("aria-invalid")).toBe("false");
    act(() => vi.runOnlyPendingTimers());
    expect(weight.getAttribute("aria-invalid")).toBe("true");
  },
);

it.each(["mouse", "touch"])(
  "defers %s fallback presses when pointer events are unavailable",
  (kind) => {
    vi.stubGlobal("PointerEvent", undefined);
    render(<PressFields />);
    const submit = screen.getByRole("button", { name: "Book delivery" });
    const weight = screen.getByRole("textbox", { name: "Weight" });
    if (kind === "mouse") fireEvent.mouseDown(submit);
    else fireEvent.touchStart(submit);
    fireEvent.blur(weight);
    expect(weight.getAttribute("aria-invalid")).toBe("false");
    if (kind === "mouse") fireEvent.mouseUp(window);
    else fireEvent.touchEnd(window);
    act(() => vi.runOnlyPendingTimers());
    expect(weight.getAttribute("aria-invalid")).toBe("true");
  },
);

it("ignores compatibility mouse/touch starts when pointer events are available", () => {
  render(<PressFields />);
  const submit = screen.getByRole("button", { name: "Book delivery" });
  fireEvent.mouseDown(submit);
  fireEvent.touchStart(submit);
  const weight = screen.getByRole("textbox", { name: "Weight" });
  fireEvent.blur(weight);
  expect(weight.getAttribute("aria-invalid")).toBe("true");
});

it("an empty field stays quiet after a cancelled submit press", () => {
  render(<PressFields />);
  const weight = screen.getByRole("textbox", { name: "Weight" });
  fireEvent.change(weight, { target: { value: "" } });
  fireEvent.pointerDown(screen.getByRole("button", { name: "Book delivery" }));
  fireEvent.blur(weight);
  fireEvent.pointerCancel(window);
  act(() => vi.runOnlyPendingTimers());
  expect(weight.getAttribute("aria-invalid")).toBe("false");
});
