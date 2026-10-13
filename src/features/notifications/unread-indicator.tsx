"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Inbox } from "./inbox";
import { useQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { Notice } from "@/lib/api/notifications";

export function UnreadIndicator() {
  const member = useMember();
  const params = useSearchParams();
  const pathname = usePathname();
  const route = pathname + "?" + params.toString();
  const [state, setState] = useState<{ route: string; open: boolean }>();
  const open = state?.route === route ? state.open : params.get("notifications") === "open";
  const setOpen = useCallback((open: boolean) => setState({ route, open }), [route]);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        !document.querySelector("dialog[open]") &&
        !container.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, setOpen]);
  // Like the mobile app, the bell shows whether any of the latest notifications
  // are unread. The backend has no unread total.
  const unread = useQuery({
    queryKey: [member.id, "unread"],
    queryFn: async ({ signal }) => {
      const latest = await api<Notice[]>("/api/customer/notifications?limit=20&offset=0", {
        signal,
      });
      return latest.some((notice) => !notice.isRead);
    },
    refetchInterval: 60000,
  });
  return (
    <div
      className="unread-indicator"
      ref={container}
      onBlur={(event) => {
        if (
          !document.querySelector("dialog[open]") &&
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        )
          setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className="notification-bell"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="notification-panel"
        aria-label={unread.data ? "Notifications, unread" : "Notifications"}
        title="Notifications"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Zm5 4h4" />
        </svg>
        {unread.data && <span className="notification-dot" aria-hidden="true" />}
      </button>
      {open && (
        <section
          id="notification-panel"
          className="notification-panel"
          aria-label="Notification inbox"
          onClick={(event) => {
            if ((event.target as Element).closest("a")) setOpen(false);
          }}
        >
          <Inbox
            onClose={() => {
              setOpen(false);
              button.current?.focus();
            }}
          />
        </section>
      )}
    </div>
  );
}
