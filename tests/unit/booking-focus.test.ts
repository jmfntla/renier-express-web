// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { focusAfterSubmit } from "@/features/booking/focus-after-submit";

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML =
    '<main id="main-content" tabindex="-1"><input id="weight"><input id="description"></main>';
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it.each(["main", "body"])(
  "reasserts an already-focused target after the tap moves focus to %s",
  (fallback) => {
    const target = document.getElementById("weight")!;
    target.focus();
    const focus = vi.spyOn(target, "focus");
    const blur = vi.fn();
    target.addEventListener("blur", blur);
    focusAfterSubmit(target);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(blur).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target);

    // Reproduce the browser's default focus move after the submit handler.
    if (fallback === "main") document.getElementById("main-content")!.focus();
    else target.blur();
    expect(document.activeElement).toBe(
      fallback === "main" ? document.getElementById("main-content") : document.body,
    );
    vi.runOnlyPendingTimers();
    expect(document.activeElement).toBe(target);
    expect(focus).toHaveBeenCalledTimes(2);
    vi.runOnlyPendingTimers();
    expect(focus).toHaveBeenCalledTimes(2);
  },
);

it("does not steal focus when the member focuses another field", () => {
  const target = document.getElementById("weight")!;
  const other = document.getElementById("description")!;
  const focus = vi.spyOn(target, "focus");
  focusAfterSubmit(target);
  other.focus();
  vi.runOnlyPendingTimers();
  expect(document.activeElement).toBe(other);
  expect(focus).toHaveBeenCalledTimes(1);
});

it("does not refocus when the target still has focus", () => {
  const target = document.getElementById("weight")!;
  const focus = vi.spyOn(target, "focus");
  focusAfterSubmit(target);
  vi.runOnlyPendingTimers();
  expect(document.activeElement).toBe(target);
  expect(focus).toHaveBeenCalledTimes(1);
});

it("does not refocus a target removed by navigation", () => {
  const target = document.getElementById("weight")!;
  const focus = vi.spyOn(target, "focus");
  focusAfterSubmit(target);
  target.remove();
  vi.runOnlyPendingTimers();
  expect(focus).toHaveBeenCalledTimes(1);
});

it("does not schedule a retry when there is no target", () => {
  focusAfterSubmit(null);
  focusAfterSubmit(undefined);
  expect(vi.getTimerCount()).toBe(0);
});
