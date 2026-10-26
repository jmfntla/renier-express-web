"use client";
import { useSyncExternalStore } from "react";

/** The width below which the shell switches to its phone layout (shell.css). */
export const PHONE_LAYOUT_QUERY = "(max-width: 959px)";

/** Whether a media query matches; false during server rendering. */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
