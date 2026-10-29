"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { OrderDetail } from "@/lib/api/bookings";
import { canCancel, cancelClosedByBatch, canReschedule } from "@/lib/api/order-actions";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { addDays, clockTime, longDate, manilaToday, shortDate } from "@/lib/format";
import { CancelBooking } from "./cancel-booking";
import { RateDelivery, RatingSummary } from "./rate-delivery";
import { RescheduleDelivery } from "./reschedule-delivery";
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

/**
 * The status block (orders-and-booking.md §4.1): the status as the h1, what it
 * means, the time that matters, then the available member actions.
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
  onDone: (message: string) => void;
  rider?: ReactNode;
}) {
  const [problem, setProblem] = useState("");
  const outcome = sameDayOutcome(order);
  const waiting = sameDayWaiting(order);
  const reschedulable = canReschedule(order.currentStatus);
  const rateable = order.currentStatus === "delivered" && order.canRate === true && !order.rating;
  const arrival = order.currentStatus === "out_for_delivery" ? arrivalFor(order, now) : undefined;
  const explanation = explanationFor(order, now);
  const meta = [
    order.referenceCode,
    waiting ? "Same-day pickup" : undefined,
    `Booked ${clockTimeOrDate(order.createdAt, now)}`,
  ]
    .filter(Boolean)
    .join(" · ");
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
      <p className="muted type-caption">{meta}</p>
      <h1 id="order-status" ref={headingRef} tabIndex={-1}>
        {headingFor(order)}
      </h1>
      {arrival && (
        <div className="arrival">
          <p className="muted type-small">{arrival.caption}</p>
          <p className="type-metric">{arrival.value}</p>
        </div>
      )}
      {explanation && <p>{explanation}</p>}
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
      {(reschedulable ||
        canCancel(order.currentStatus) ||
        cancelClosedByBatch(order.currentStatus) ||
        order.currentStatus === "cancelled") && (
        <div className="button-row status-actions">
          {reschedulable && (
            <RescheduleDelivery
              order={order}
              primary={order.currentStatus === "failed_attempt"}
              disabled={!online}
              openOnLoad={action === "reschedule"}
              onDone={onDone}
              onProblem={setProblem}
            />
          )}
          {cancelClosedByBatch(order.currentStatus) && (
            <p className="muted type-small">
              This booking can no longer be cancelled because it is assigned to a batch.{" "}
              <Link className="text-link" href="/contact-support">
                Contact support
              </Link>
            </p>
          )}
          {canCancel(order.currentStatus) && (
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
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      {!online && (reschedulable || canCancel(order.currentStatus) || rateable) && (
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
