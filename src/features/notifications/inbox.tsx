"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useMember } from "@/features/auth/member-session";
import type { Notice } from "@/lib/api/notifications";
import { FormMessage } from "@/components/ui/form-controls";
export function Inbox({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [target, setTarget] = useState<Notice | "all">("all");
  const [deleteError, setDeleteError] = useState("");
  function confirmDelete(value: Notice | "all") {
    setTarget(value);
    setDeleteError("");
    dialog.current?.showModal();
  }
  const member = useMember();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const query = useInfiniteQuery({
    queryKey: [member.id, "notifications"],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      api<Notice[]>(`/api/customer/notifications?limit=20&offset=${pageParam}`, { signal }),
    getNextPageParam: (last, pages) => (last.length === 20 ? pages.length * 20 : undefined),
    refetchInterval: 60000,
  });
  async function mutate(path: string, method: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setDeleteError("");
    try {
      await api(`/api/customer/notifications${path}`, { method });
      await Promise.all([
        query.refetch(),
        client.invalidateQueries({ queryKey: [member.id, "unread"] }),
      ]);
      if (method === "DELETE") {
        dialog.current?.close();
        heading.current?.focus();
      }
    } catch (e) {
      if (method === "DELETE") setDeleteError((e as Error).message);
      else setError((e as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const items = query.data?.pages.flat() ?? [];
  return (
    <>
      <div className="inbox-heading">
        <h2 ref={heading} tabIndex={-1}>
          Notifications
        </h2>
        <button type="button" className="text-button" onClick={onClose}>
          Close notifications
        </button>
      </div>
      <div className="inbox-toolbar">
        <Link className="text-link" href="/member/notification-preferences">
          Preferences
        </Link>
        <button
          type="button"
          className="text-button"
          disabled={busy || !items.length}
          onClick={() => mutate("/read/all", "PATCH")}
        >
          Mark all as read
        </button>
      </div>
      {(error || query.error) && <FormMessage>{error || query.error?.message}</FormMessage>}
      {query.isPending && <p role="status">Loading notifications...</p>}
      {!query.isPending && !query.error && !items.length && (
        <section className="card empty-panel">
          <h2>No notifications</h2>
        </section>
      )}
      <div className="order-list">
        {items.map((item) => (
          <article key={item.id} className={`card notification ${item.isRead ? "" : "unread"}`}>
            <h2>{item.title}</h2>
            <p>{item.body}</p>
            <time className="muted" dateTime={item.createdAt}>
              {new Intl.DateTimeFormat("en-PH", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Manila",
              }).format(new Date(item.createdAt))}
            </time>
            <div className="actions">
              {item.data?.orderId && /^[A-Za-z0-9_-]+$/.test(item.data.orderId) && (
                <Link className="text-link" href={`/member/bookings/${item.data.orderId}`}>
                  View order
                </Link>
              )}
              {!item.isRead && (
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() => mutate(`/${item.id}/read`, "PATCH")}
                >
                  Mark as read
                </button>
              )}
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => confirmDelete(item)}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {query.hasNextPage && (
        <div className="actions section-gap">
          <button
            type="button"
            className="button secondary"
            disabled={query.isFetching}
            onClick={() => query.fetchNextPage()}
          >
            Load more
          </button>
        </div>
      )}
      <div className="actions section-gap inbox-footer">
        <button
          type="button"
          className="button secondary"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          Refresh
        </button>
        {items.length > 0 && (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => confirmDelete("all")}
          >
            Clear all
          </button>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="delete-notification-title"
        aria-describedby="delete-notification-description"
        onCancel={(event) => {
          if (pending.current) event.preventDefault();
        }}
      >
        <h2 id="delete-notification-title">
          {target === "all" ? "Clear all notifications?" : "Delete notification?"}
        </h2>
        <p id="delete-notification-description">
          {target === "all"
            ? "This deletes all your notifications, including ones not shown on this page."
            : `This deletes “${target.title}” from your notifications.`}
        </p>
        {deleteError && <p role="alert">{deleteError}</p>}
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => mutate(target === "all" ? "" : `/${target.id}`, "DELETE")}
          >
            {busy
              ? "Deleting..."
              : target === "all"
                ? "Delete all notifications"
                : "Delete notification"}
          </button>
        </div>
      </dialog>
    </>
  );
}
