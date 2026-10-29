"use client";
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import type { FieldErrors } from "./booking-rules";

export type BookingFieldBlur = (field: keyof FieldErrors, value: unknown) => void;
export type SubmitPressHandlers = Pick<
  ComponentProps<"button">,
  "onPointerDown" | "onPointerUp" | "onPointerCancel" | "onMouseDown" | "onTouchStart" | "onClick"
>;

/** Empty fields wait for submit; fields left with a value validate live. */
export function useTouchedFields() {
  const [touched, setTouched] = useState<ReadonlySet<keyof FieldErrors>>(() => new Set());
  const submitPressing = useRef(false);
  const pendingBlur = useRef(new Set<keyof FieldErrors>());
  const releaseTimer = useRef<number | undefined>(undefined);

  const finishSubmitPress = useCallback(() => {
    if (!submitPressing.current || releaseTimer.current !== undefined) return;
    releaseTimer.current = window.setTimeout(() => {
      releaseTimer.current = undefined;
      submitPressing.current = false;
      const pending = pendingBlur.current;
      pendingBlur.current = new Set();
      if (!pending.size) return;
      setTouched((current) => new Set([...current, ...pending]));
    }, 0);
  }, []);

  function startSubmitPress() {
    if (releaseTimer.current !== undefined) window.clearTimeout(releaseTimer.current);
    releaseTimer.current = undefined;
    submitPressing.current = true;
  }

  function startFallbackPress() {
    if (!window.PointerEvent) startSubmitPress();
  }

  useEffect(() => {
    const events = window.PointerEvent
      ? ["pointerup", "pointercancel"]
      : ["mouseup", "touchend", "touchcancel"];
    for (const event of events) window.addEventListener(event, finishSubmitPress);
    return () => {
      for (const event of events) window.removeEventListener(event, finishSubmitPress);
      if (releaseTimer.current !== undefined) window.clearTimeout(releaseTimer.current);
    };
  }, [finishSubmitPress]);

  const onBlur: BookingFieldBlur = (field, value) => {
    const hasValue = typeof value === "string" ? Boolean(value.trim()) : Boolean(value);
    if (!hasValue || touched.has(field)) return;
    // Inline errors must not move the submit button between press and release.
    if (submitPressing.current) {
      pendingBlur.current.add(field);
      return;
    }
    setTouched((current) => new Set(current).add(field));
  };

  function visibleErrors(live: FieldErrors, submitted: boolean, extra: FieldErrors): FieldErrors {
    const visible: FieldErrors = {};
    for (const field of Object.keys(live) as (keyof FieldErrors)[]) {
      if (submitted || touched.has(field)) visible[field] = live[field];
    }
    return { ...visible, ...extra };
  }

  const submitPressHandlers: SubmitPressHandlers = {
    onPointerDown: startSubmitPress,
    onPointerUp: finishSubmitPress,
    onPointerCancel: finishSubmitPress,
    onMouseDown: startFallbackPress,
    onTouchStart: startFallbackPress,
    onClick: finishSubmitPress,
  };

  return { onBlur, visibleErrors, submitPressHandlers };
}
