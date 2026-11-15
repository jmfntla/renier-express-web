"use client";
import { useConfirmNavigation } from "@/components/layout/unsaved-changes";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Notice } from "@/lib/api/notifications";
import { useMember } from "@/features/auth/member-session";
import { useOnline } from "@/features/auth/connectivity";
import { useRecentOrders } from "@/features/bookings/recent-orders";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { relativeTimestamp } from "@/lib/format";
import { noticeOrderId, notificationsKey, useNotifications } from "./notification-query";

type Pages = InfiniteData<Notice[], number>;

/**
 * The order's reference shows once, in the row's last line, so the app
 * (notifications_screen.dart) takes it and the order id out of the text.
 */
export function withoutReferences(body: string, references: (string | undefined)[]) {
  let text = body;
  for (const reference of references) if (reference) text = text.split(reference).join("");
  return text.replace(/ {2,}/g, " ").trim();
}

/**
 * The floating inbox (shell-and-public.md §3.3). Each row is one link that
 * marks the notification read and opens its order. Delete removes one row at
 * once; Clear all asks first.
 */
export function Inbox({ onClose }: { onClose: (returnFocus: boolean) => void }) {
  const member = useMember();
  const approved = member.registrationStatus === "approved";
  const client = useQueryClient();
  const router = useRouter();
  const confirmNavigation = useConfirmNavigation();
  const online = useOnline();
  const query = useNotifications();
  // The recipient's name comes from the order; pending members have no orders.
  const orders = useRecentOrders("", approved);
  const heading = useRef<HTMLHeadingElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearError, setClearError] = useState("");
  const pending = useRef(false);
  const key = notificationsKey(member.id);
  const items = query.data?.pages.flat() ?? [];
  const unread = items.some((item) => !item.isRead);
  const orderById = new Map((orders.data?.items ?? []).map((order) => [order.id, order]));

  function focusRow(id: string | undefined) {
    const element = id ? rows.current.get(id) : undefined;
    (element ?? heading.current)?.focus();
  }

  async function markAllRead() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/api/customer/notifications/read/all", { method: "PATCH" });
      await query.refetch();
      setStatus("All notifications marked as read.");
      heading.current?.focus();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function open(item: Notice, href: string | undefined) {
    if (!item.isRead) {
      try {
        await api(`/api/customer/notifications/${encodeURIComponent(item.id)}/read`, {
          method: "PATCH",
        });
      } catch {
        // Opening the order still works; the row stays unread and shows so.
      }
      void client.invalidateQueries({ queryKey: key });
    }
    if (href) {
      onClose(false);
      router.push(href);
    }
  }

  async function remove(item: Notice) {
    if (pending.current) return;
    pending.current = true;
    setError("");
    const index = items.findIndex((candidate) => candidate.id === item.id);
    const next = items[index + 1]?.id ?? items[index - 1]?.id;
    const before = client.getQueryData<Pages>(key);
    client.setQueryData<Pages>(key, (data) =>
      data
        ? { ...data, pages: data.pages.map((page) => page.filter((n) => n.id !== item.id)) }
        : data,
    );
    focusRow(next);
    try {
      await api(`/api/customer/notifications/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      setStatus("Notification deleted.");
    } catch (e) {
      // Put the row back where it was; there is no undo endpoint, so nothing is resent.
      client.setQueryData(key, before);
      setError((e as Error).message);
    } finally {
      pending.current = false;
      void client.invalidateQueries({ queryKey: key });
    }
  }

  async function clearAll() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setClearError("");
    try {
      await api("/api/customer/notifications", { method: "DELETE" });
      await query.refetch();
      setConfirmClear(false);
      setStatus("All notifications cleared.");
    } catch (e) {
      setClearError((e as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  // After "Load more", focus moves to the first new row once it is on the page.
  const [focusAfterLoad, setFocusAfterLoad] = useState<string>();
  useEffect(() => {
    if (!focusAfterLoad || !rows.current.has(focusAfterLoad)) return;
    rows.current.get(focusAfterLoad)?.focus();
    setFocusAfterLoad(undefined);
  }, [focusAfterLoad, items.length]);

  async function loadMore() {
    const count = items.length;
    const result = await query.fetchNextPage();
    setFocusAfterLoad(result.data?.pages.flat()[count]?.id);
  }

  return (
    <>
      <div className="inbox-head">
        <h2 ref={heading} tabIndex={-1} id="inbox-title" className="type-heading-2">
          Notifications
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close notifications"
          onClick={() => onClose(true)}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="inbox-toolbar">
        <Link
          className="quiet-link"
          href="/member/profile#notifications"
          onClick={() => onClose(false)}
        >
          Notification settings
          <Icon name="chevron" size={16} />
        </Link>
        {unread && (
          <Button variant="secondary" small disabled={busy || !online} onClick={markAllRead}>
            Mark all as read
          </Button>
        )}
      </div>
      <p className="sr-only" role="status">
        {status}
      </p>
      {error && (
        <p className="inbox-error" role="alert">
          {error}
        </p>
      )}
      <div className="inbox-body">
        {query.isPending && (
          <ul className="inbox-list" aria-label="Loading notifications">
            {[0, 1, 2].map((row) => (
              <li key={row} className="inbox-skeleton">
                <span className="skeleton-line" />
                <span className="skeleton-line short" />
              </li>
            ))}
          </ul>
        )}
        {query.isError && !items.length && (
          <div className="inbox-message" role="alert">
            <p>{query.error.message}</p>
            <Button variant="secondary" small onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {query.isSuccess && !items.length && (
          <div className="inbox-message">
            <p className="type-body-strong">No notifications yet</p>
            <p className="muted">Booking and delivery updates will appear here.</p>
          </div>
        )}
        {items.length > 0 && (
          <ul className="inbox-list" aria-labelledby="inbox-title">
            {items.map((item) => {
              const orderId = noticeOrderId(item);
              const order = orderId ? orderById.get(orderId) : undefined;
              const href = orderId ? `/member/bookings/${orderId}` : undefined;
              const body = order
                ? withoutReferences(item.body, [order.referenceCode, orderId])
                : item.body;
              const detail = order ? `${order.recipientName} · ${body}` : body;
              const meta = [relativeTimestamp(item.createdAt), order?.referenceCode]
                .filter(Boolean)
                .join(" · ");
              const content = (
                <>
                  <span className="inbox-dot" aria-hidden="true" />
                  <span className="inbox-title">{item.title}</span>
                  {!item.isRead && <span className="sr-only">(unread)</span>}
                  <span className="inbox-detail">{detail}</span>
                  <time className="inbox-meta" dateTime={item.createdAt}>
                    {meta}
                  </time>
                </>
              );
              const register = (element: HTMLElement | null) => {
                if (element) rows.current.set(item.id, element);
                else rows.current.delete(item.id);
              };
              return (
                <li key={item.id} className="inbox-row" data-unread={!item.isRead}>
                  {href ? (
                    <Link
                      ref={register}
                      href={href}
                      data-unsaved-navigation="action"
                      className="inbox-target"
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                          return;
                        event.preventDefault();
                        confirmNavigation(() => void open(item, href));
                      }}
                    >
                      {content}
                    </Link>
                  ) : !item.isRead ? (
                    <button
                      ref={register}
                      type="button"
                      className="inbox-target"
                      onClick={() => void open(item, undefined)}
                    >
                      {content}
                    </button>
                  ) : (
                    <div ref={register} className="inbox-target" tabIndex={-1}>
                      {content}
                    </div>
                  )}
                  <button
                    type="button"
                    className="icon-button inbox-delete"
                    aria-label={`Delete notification: ${item.title}`}
                    disabled={!online}
                    onClick={() => void remove(item)}
                  >
                    <Icon name="delete" size={20} />
                  </button>
                </li>
              );
            })}
            {query.hasNextPage && (
              <li className="inbox-more">
                <Button
                  variant="secondary"
                  small
                  busy={query.isFetchingNextPage}
                  busyLabel="Loading…"
                  onClick={() => void loadMore()}
                >
                  Load more
                </Button>
              </li>
            )}
          </ul>
        )}
      </div>
      {items.length > 0 && (
        <div className="inbox-foot">
          <button
            ref={clearButton}
            type="button"
            className="inbox-clear"
            disabled={busy || !online}
            onClick={() => {
              setClearError("");
              setConfirmClear(true);
            }}
          >
            <Icon name="delete" size={16} />
            Clear all
          </button>
        </div>
      )}
      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        busy={busy}
        role="alertdialog"
        title="Clear all notifications?"
        description="This deletes every notification, including older ones not loaded yet. This cannot be undone."
        returnFocus={items.length ? clearButton : heading}
      >
        {clearError && (
          <p className="field-error" role="alert">
            {clearError}
          </p>
        )}
        <DialogActions>
          <Button variant="secondary" disabled={busy} onClick={() => setConfirmClear(false)}>
            Cancel
          </Button>
          <Button variant="danger" busy={busy} busyLabel="Clearing…" onClick={clearAll}>
            Clear all
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
