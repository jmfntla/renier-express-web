"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { OrderDetail } from "@/lib/api/bookings";
import { canCancel, cancelClosedByBatch } from "@/lib/api/order-actions";
import { statusRole } from "@/lib/api/order-status";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { addDays, clockTime, longDate, manilaToday, shortDate } from "@/lib/format";
import { CancelBooking } from "./cancel-booking";
import { RateDelivery, RatingSummary } from "./rate-delivery";
import { EditContacts } from "./edit-contacts";
import { canEditBooking, legEditability, lockedMessage } from "./leg-editing";
import { ReferenceCode } from "./reference-code";
import { RescheduleBooking } from "./reschedule-booking";
import {
  arrivalFor,
  deadlineText,
  explanationFor,
  headingFor,
  sameDayOutcome,
  sameDayWaiting,
} from "./order-story";

export type StatusNotice = { tone: "success" | "info"; title: string; text?: string };

/** The same-day waiting box (Figma screen 42): deadline, progress and what happens next. */
function SameDayWait({ order, now }: { order: OrderDetail; now: number }) {
  const deadline = deadlineText(order, now);
  const expires = Date.parse(order.intradayExpiresAt ?? "");
  const booked = Date.parse(order.createdAt);
  const share =
    Number.isFinite(expires) && Number.isFinite(booked) && expires > booked
      ? Math.min(1, Math.max(0, (now - booked) / (expires - booked)))
      : 0;
  return (
    <div className="same-day-wait">
      <div className="same-day-wait-top">
        <p className="type-body-strong">{deadline?.text}</p>
        <StatusChip status={order.currentStatus} />
      </div>
      <div className="wait-track" aria-hidden="true">
        <span style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="type-small">
        If no rider accepts in time, your pickup moves to {longDate(addDays(manilaToday(now), 1))}{" "}
        and your booking stays.
      </p>
    </div>
  );
}

/** The arrival estimate while out for delivery (the app's _EtaCard). */
function Arrival({ order, now }: { order: OrderDetail; now: number }) {
  const arrival = arrivalFor(order, now);
  return (
    <div className="arrival">
      <span className="arrival-icon" aria-hidden="true">
        <Icon name="timer" size={24} />
      </span>
      <div>
        <p className="muted type-small">{arrival.caption}</p>
        <p className="type-metric">{arrival.value}</p>
      </div>
    </div>
  );
}

/**
 * When neither leg can change, why: only a leg a rider is already scheduled
 * for needs saying, since a finished or closed leg reads from the status.
 */
function LockNote({ order }: { order: OrderDetail }) {
  const lines = (["pickup", "delivery"] as const)
    .map((leg) => ({ leg, editability: legEditability(order, leg) }))
    .filter(({ editability }) => editability.reason === "batched")
    .map(({ leg, editability }) => lockedMessage(editability, leg));
  if (!lines.length) return null;
  return (
    <p className="lock-note muted type-small">
      <Icon name="lock" size={18} />
      <span>{lines.join(" ")}</span>
    </p>
  );
}

/**
 * The status block (orders-and-booking.md §4.1, the top of the app's booking
 * detail): the reference, the status as the h1 in its status colour, what it
 * means, the arrival time, the rider, then the member actions. Reschedule and
 * Edit contact details show only while a leg is open (orderDetail.editability).
 */
export function StatusBlock({
  order,
  now,
  notice,
  headingRef,
  online,
  action,
  onDone,
  rider,
}: {
  order: OrderDetail;
  now: number;
  notice?: StatusNotice;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  online: boolean;
  action: string | null;
  onDone: (notice: StatusNotice) => void;
  rider?: ReactNode;
}) {
  const [problem, setProblem] = useState("");
  const outcome = sameDayOutcome(order);
  const waiting = sameDayWaiting(order);
  const editable = canEditBooking(order);
  const cancellable = canCancel(order.currentStatus);
  const rateable = order.currentStatus === "delivered" && order.canRate === true && !order.rating;
  const explanation = explanationFor(order, now);
  const meta = [
    waiting ? "Same-day pickup" : undefined,
    `Booked ${clockTimeOrDate(order.createdAt, now)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const actions =
    editable ||
    cancellable ||
    cancelClosedByBatch(order.currentStatus) ||
    order.currentStatus === "cancelled";
  return (
    <section className="status-block" aria-labelledby="order-status">
      {notice && !(outcome && order.currentStatus === "confirmed") && (
        <Notice tone={notice.tone} title={notice.title} headingLevel={2}>
          {notice.text && <p>{notice.text}</p>}
        </Notice>
      )}
      {outcome === "accepted" && order.currentStatus === "confirmed" && (
        <Notice tone="success" title="A rider accepted your same-day pickup.">
          <p>Pickup today.</p>
        </Notice>
      )}
      {outcome === "moved" && order.currentStatus === "confirmed" && (
        <Notice tone="info" title="No rider accepted in time.">
          <p>Pickup moved to {longDate(order.preferredPickupDate, now)}.</p>
        </Notice>
      )}
      <ReferenceCode code={order.referenceCode} />
      <p className="muted type-caption">{meta}</p>
      <h1
        id="order-status"
        ref={headingRef}
        tabIndex={-1}
        className="status-heading"
        data-role={statusRole(order.currentStatus)}
      >
        {headingFor(order)}
      </h1>
      {explanation && <p>{explanation}</p>}
      {order.currentStatus === "out_for_delivery" && <Arrival order={order} now={now} />}
      {waiting && <SameDayWait order={order} now={now} />}
      {waiting && (
        <p className="muted type-small">
          This page updates by itself. You can leave it and we&apos;ll notify you.
        </p>
      )}
      {rider}
      {order.rating && <RatingSummary rating={order.rating} />}
      {rateable && (
        <RateDelivery order={order} disabled={!online} focusOnLoad={action === "rate"} />
      )}
      {actions && (
        <div className="button-row stack-on-phone status-actions">
          {editable && (
            <RescheduleBooking
              order={order}
              disabled={!online}
              openOnLoad={action === "reschedule"}
              onDone={onDone}
              onProblem={setProblem}
            />
          )}
          {editable && (
            <EditContacts order={order} disabled={!online} onDone={onDone} onProblem={setProblem} />
          )}
          {cancelClosedByBatch(order.currentStatus) && (
            <p className="muted type-small">
              This booking can no longer be cancelled because it is assigned to a batch.{" "}
              <Link className="text-link" href="/contact-support">
                Contact support
              </Link>
            </p>
          )}
          {cancellable && (
            <CancelBooking
              order={order}
              disabled={!online}
              onDone={onDone}
              onProblem={setProblem}
            />
          )}
          {order.currentStatus === "cancelled" && (
            <ButtonLink href="/member/bookings/new" variant="secondary">
              Book a delivery
            </ButtonLink>
          )}
        </div>
      )}
      {!editable && <LockNote order={order} />}
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      {!online && (editable || cancellable || rateable) && (
        <p className="muted type-small">You&apos;re offline.</p>
      )}
    </section>
  );
}

/** "3:30 PM" for something booked today, otherwise "Oct 1". */
function clockTimeOrDate(value: string, now: number) {
  const today = manilaToday(Date.parse(value)) === manilaToday(now);
  return today ? clockTime(value) : shortDate(value, now);
}
