"use client";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import type { OrderDetail } from "@/lib/api/bookings";
import { statusLabel } from "@/lib/api/order-status";

export function bookingKey(memberId: string, id: string) {
  return [memberId, "booking", id] as const;
}

export function bookingPath(id: string) {
  return `/api/customer/bookings/${encodeURIComponent(id)}`;
}

type Write<T> = {
  /** Whether the freshly read order still allows the change. */
  allowed: (order: OrderDetail) => boolean;
  /** What the member is told when it no longer does ("cancelled", "rescheduled"). */
  verb: string;
  /** A more precise refusal than the status line, such as why a leg is locked. */
  refusal?: (order: OrderDetail) => string | undefined;
  /** Sends the change once and returns the order as it is afterwards. */
  send: (fresh: OrderDetail) => Promise<T>;
  /** Applies the result to the cached order. */
  apply: (fresh: OrderDetail, result: T) => OrderDetail;
  /** Whether a re-read order shows the change happened. */
  happened: (order: OrderDetail) => boolean;
};

export type WriteOutcome = "done" | "refused" | "uncertain";
export type WriteResult = {
  outcome: WriteOutcome;
  message: string;
  /** Refused before sending, because the fresh read no longer allows it. */
  stale?: boolean;
};

/**
 * Every order write (cancel, reschedule, contacts, rate) reads the order first, is sent
 * once, and never retries. When the result is unknown (the connection dropped
 * or the server failed after sending), the order is read again and the page
 * shows what is true; nothing is resent.
 */
export function useOrderWrite(order: OrderDetail) {
  const member = useMember();
  const cache = useQueryClient();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function refreshRelated() {
    void cache.invalidateQueries({ queryKey: [member.id, "orders"] });
    void cache.invalidateQueries({ queryKey: [member.id, "notifications"] });
  }

  async function read() {
    const fresh = await api<OrderDetail>(bookingPath(order.id));
    cache.setQueryData(bookingKey(member.id, order.id), fresh);
    return fresh;
  }

  async function run<T>(write: Write<T>): Promise<WriteResult> {
    if (lock.current) return { outcome: "refused", message: "" };
    lock.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      const fresh = await read();
      if (!write.allowed(fresh)) {
        const message =
          write.refusal?.(fresh) ??
          `This booking can no longer be ${write.verb}. It is now ${statusLabel(fresh.currentStatus).toLowerCase()}.`;
        setError(message);
        return { outcome: "refused", message, stale: true };
      }
      sent = true;
      const result = await write.send(fresh);
      cache.setQueryData(bookingKey(member.id, order.id), write.apply(fresh, result));
      refreshRelated();
      return { outcome: "done", message: "" };
    } catch (e) {
      const unknown = sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500);
      if (!unknown) {
        const message = (e as Error).message;
        setError(message);
        if (sent) refreshRelated();
        return { outcome: "refused", message };
      }
      try {
        const current = await read();
        refreshRelated();
        if (write.happened(current)) return { outcome: "done", message: "" };
      } catch {
        // The page keeps polling; the message below still applies.
      }
      const message =
        "We couldn't confirm whether this went through. The order shows its latest status.";
      setError(message);
      return { outcome: "uncertain", message };
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { run, busy, error, setError };
}
