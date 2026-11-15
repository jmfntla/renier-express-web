"use client";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { Inbox } from "./inbox";
import { useNotifications } from "./notification-query";

/**
 * The bell and its floating inbox. Escape and the close button return focus
 * to the bell; an outside click or tabbing out closes it without moving focus
 * away from where the member went. A pending Clear all confirmation keeps it open.
 */
export function NotificationBell({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const query = useNotifications();
  const unread = Boolean(query.data?.pages.flat().some((notice) => !notice.isRead));

  useEffect(() => {
    if (!open) return;
    const dialogOpen = () => Boolean(document.querySelector("dialog[open]"));
    function outside(event: PointerEvent) {
      if (dialogOpen()) return;
      if (!container.current?.contains(event.target as Node)) onOpenChange(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || dialogOpen()) return;
      onOpenChange(false);
      bell.current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, onOpenChange]);

  // Opening (from the bell or ?notifications=open) refreshes the list and
  // focuses the panel heading.
  const refetch = query.refetch;
  useEffect(() => {
    if (!open) return;
    void refetch();
    container.current?.querySelector<HTMLElement>("#inbox-title")?.focus();
  }, [open, refetch]);

  return (
    <div
      className="bell"
      ref={container}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!open || !next || document.querySelector("dialog[open]")) return;
        if (!event.currentTarget.contains(next)) onOpenChange(false);
      }}
    >
      <button
        ref={bell}
        type="button"
        className="icon-button icon-button-outlined bell-button"
        aria-label={unread ? "Notifications, unread" : "Notifications"}
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => onOpenChange(!open)}
      >
        <Icon name="bell" size={20} />
        {unread && <span className="bell-dot" aria-hidden="true" />}
      </button>
      {open && (
        <section id="notification-panel" className="inbox overlay" aria-label="Notification inbox">
          <Inbox
            onClose={(returnFocus) => {
              onOpenChange(false);
              if (returnFocus) bell.current?.focus();
            }}
          />
        </section>
      )}
    </div>
  );
}
