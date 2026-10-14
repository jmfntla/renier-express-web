"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import {
  canCancel,
  canReschedule,
  philippineToday,
  projectedPickupDate,
  ratingInput,
  rescheduleInput,
} from "@/lib/api/order-actions";
import type { OrderDetail } from "@/lib/api/bookings";
import type { Capacity } from "@/lib/api/shipping";

type Action = "cancel" | "reschedule" | "rating";
const titles = {
  cancel: "Cancel this booking?",
  reschedule: "Reschedule booking",
  rating: "Rate your delivery",
};
const successMessages = {
  cancel: "Booking cancelled.",
  rating: "Thank you. Your rating has been submitted.",
};

export function OrderActions({ order }: { order: OrderDetail }) {
  const member = useMember();
  const cache = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const successNotice = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const baseline = useRef(order);
  const [action, setAction] = useState<Action>("cancel");
  const [date, setDate] = useState("");
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  useEffect(() => {
    if (success) successNotice.current?.focus();
  }, [success]);
  const path = `/api/customer/bookings/${encodeURIComponent(order.id)}`;
  const eligible = (current: OrderDetail, selected: Action) =>
    selected === "cancel"
      ? canCancel(current.currentStatus)
      : selected === "reschedule"
        ? canReschedule(current.currentStatus)
        : current.currentStatus === "delivered" && current.canRate === true && !current.rating;

  function open(selected: Action) {
    if (lock.current || uncertain) return;
    baseline.current = order;
    setAction(selected);
    setError("");
    setSuccess("");
    setDate("");
    setStars(0);
    setComment("");
    dialog.current?.showModal();
  }
  function refreshRelated() {
    void cache.invalidateQueries({ queryKey: [member.id, "booking", order.id] });
    void cache.invalidateQueries({ queryKey: [member.id, "orders"] });
    void cache.invalidateQueries({ queryKey: [member.id, "unread"] });
    void cache.invalidateQueries({ queryKey: [member.id, "notifications"] });
    void cache.invalidateQueries({ predicate: (query) => query.queryKey.includes("capacity") });
  }
  function complete(current: OrderDetail) {
    cache.setQueryData([member.id, "booking", order.id], current);
    setUncertain(false);
    setError("");
    setSuccess(
      action === "reschedule"
        ? `Delivery rescheduled. Pickup is scheduled for ${current.preferredPickupDate.slice(0, 10)}.`
        : successMessages[action],
    );
    dialog.current?.close();
    refreshRelated();
  }
  async function checkOutcome() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const current = await api<OrderDetail>(path);
      cache.setQueryData([member.id, "booking", order.id], current);
      const confirmed =
        action === "cancel"
          ? current.currentStatus === "cancelled"
          : action === "rating"
            ? !!current.rating
            : current.preferredDeliveryDate.slice(0, 10) === date;
      if (confirmed) complete(current);
      else
        setError(
          "The latest order does not confirm the change yet. Refresh again before taking further action.",
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (lock.current || uncertain) return;
    setError("");
    if (action === "rating" && !ratingInput.safeParse({ stars, comment }).success) {
      setError("Choose a rating from 1 to 5 stars and use at most 500 characters.");
      return;
    }
    if (
      action === "reschedule" &&
      (!rescheduleInput.safeParse({ newDate: date }).success ||
        date < philippineToday() ||
        date === order.preferredDeliveryDate.slice(0, 10))
    ) {
      setError("Choose a different date, today or later.");
      return;
    }
    lock.current = true;
    setBusy(true);
    let sent = false;
    try {
      const fresh = await api<OrderDetail>(path);
      cache.setQueryData([member.id, "booking", order.id], fresh);
      if (!eligible(fresh, action))
        throw new Error("This action is no longer available. The order has been refreshed.");
      const previous = baseline.current;
      baseline.current = fresh;
      if (
        fresh.currentStatus !== previous.currentStatus ||
        fresh.preferredPickupDate !== previous.preferredPickupDate ||
        fresh.preferredDeliveryDate !== previous.preferredDeliveryDate
      )
        throw new Error(
          "The order changed. Review its updated status and dates before confirming again.",
        );
      if (action === "reschedule") {
        const capacity = await api<Capacity>(`/api/customer/ai/capacity/${date}`);
        if (capacity.date !== date || capacity.remainingCapacity < 1)
          throw new Error("This date has no available capacity. Choose another date.");
      }
      sent = true;
      if (action === "cancel") {
        const result = await api<{ id: string; currentStatus: "cancelled" }>(path + "/cancel", {
          method: "PATCH",
          body: {},
        });
        if (result.id !== order.id || result.currentStatus !== "cancelled")
          throw new ClientError("Unexpected response.", 502);
        complete({ ...fresh, currentStatus: result.currentStatus });
      } else if (action === "reschedule") {
        const result = await api<OrderDetail>(path + "/reschedule", {
          method: "PATCH",
          body: { newDate: date },
        });
        if (result.id !== order.id || result.preferredDeliveryDate.slice(0, 10) !== date)
          throw new ClientError("Unexpected response.", 502);
        complete(result);
      } else {
        const result = await api<NonNullable<OrderDetail["rating"]>>(path + "/rating", {
          method: "POST",
          body: ratingInput.parse({ stars, ...(comment.trim() ? { comment } : {}) }),
        });
        if (result.orderId !== order.id) throw new ClientError("Unexpected response.", 502);
        complete({ ...fresh, canRate: false, rating: result });
      }
    } catch (e) {
      if (sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500)) {
        setUncertain(true);
        setError(
          "The response was lost or could not be verified. The change may have been saved. Refresh the order to check; do not submit it again.",
        );
      } else {
        setError((e as Error).message);
        if (sent) refreshRelated();
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      {success && (
        <p ref={successNotice} tabIndex={-1} className="notice success section-gap" role="status">
          {success}
        </p>
      )}
      {uncertain && (
        <section className="notice section-gap" role="status">
          <p>The result of your last change is not confirmed.</p>
          {error && <p>{error}</p>}
          <button type="button" className="button secondary" disabled={busy} onClick={checkOutcome}>
            Refresh order status
          </button>
        </section>
      )}
      {order.rating && (
        <section className="card section-gap">
          <h2>Your delivery rating</h2>
          <p aria-label={`${order.rating.stars} out of 5 stars`}>
            <span aria-hidden="true">
              {"★".repeat(order.rating.stars)}
              {"☆".repeat(5 - order.rating.stars)}
            </span>{" "}
            · {order.rating.stars}/5
          </p>
          {order.rating.comment && <p className="rating-comment">{order.rating.comment}</p>}
        </section>
      )}
      <div className="actions section-gap">
        {canReschedule(order.currentStatus) && (
          <button
            type="button"
            className="button secondary"
            disabled={busy || uncertain}
            onClick={() => open("reschedule")}
          >
            Reschedule
          </button>
        )}
        {eligible(order, "rating") && (
          <button
            type="button"
            className="button"
            disabled={busy || uncertain}
            onClick={() => open("rating")}
          >
            Rate delivery
          </button>
        )}
        {canCancel(order.currentStatus) && (
          <button
            type="button"
            className="text-button"
            disabled={busy || uncertain}
            onClick={() => open("cancel")}
          >
            Cancel booking
          </button>
        )}
      </div>
      <dialog
        ref={dialog}
        className="order-action-dialog"
        aria-labelledby="order-action-title"
        aria-describedby="order-action-context"
        onCancel={(event) => {
          if (lock.current) event.preventDefault();
        }}
      >
        <h2 id="order-action-title">{titles[action]}</h2>
        <p id="order-action-context">
          {order.referenceCode} · {order.currentStatus.replaceAll("_", " ")}
        </p>
        {action === "cancel" && (
          <p>
            This cancels the booking. You will need to create a new booking if you still need the
            delivery.
          </p>
        )}
        {action === "reschedule" && (
          <>
            <p>
              Delivery will move to the selected date. Pickup stays on its current date unless it
              has not happened and that date no longer fits the new delivery schedule.
            </p>
            <p className="muted">
              Current pickup: {order.preferredPickupDate.slice(0, 10)} · Delivery:{" "}
              {order.preferredDeliveryDate.slice(0, 10)}
            </p>
            {date && (
              <p>
                {projectedPickupDate(order.currentStatus, order.preferredPickupDate, date) ===
                order.preferredPickupDate.slice(0, 10)
                  ? `Pickup stays on ${order.preferredPickupDate.slice(0, 10)}.`
                  : `Pickup moves to ${projectedPickupDate(order.currentStatus, order.preferredPickupDate, date)} because its current date no longer fits.`}
              </p>
            )}
          </>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <fieldset className="plain-fieldset form-stack" disabled={busy || uncertain}>
            {action === "reschedule" && (
              <div className="field">
                <label htmlFor="reschedule-date">New delivery date</label>
                <input
                  id="reschedule-date"
                  type="date"
                  min={philippineToday()}
                  required
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
            )}
            {action === "rating" && (
              <>
                <fieldset className="plain-fieldset">
                  <legend>Delivery rating</legend>
                  <div className="rating-options">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="stars"
                          value={value}
                          checked={stars === value}
                          onChange={() => setStars(value)}
                          required
                        />
                        {value} {value === 1 ? "star" : "stars"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="field">
                  <label htmlFor="rating-comment">Comment (optional)</label>
                  <textarea
                    id="rating-comment"
                    rows={3}
                    maxLength={500}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                  <span className="muted">{comment.length}/500</span>
                </div>
              </>
            )}
          </fieldset>
          {error && (
            <p className="notice danger section-gap" role="alert">
              {error}
            </p>
          )}
          <div className="actions section-gap">
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Close
            </button>
            {uncertain ? (
              <button type="button" className="button" disabled={busy} onClick={checkOutcome}>
                Refresh order status
              </button>
            ) : (
              <button type="submit" className="button" disabled={busy}>
                {busy
                  ? "Checking..."
                  : action === "cancel"
                    ? "Confirm cancellation"
                    : action === "reschedule"
                      ? "Confirm reschedule"
                      : "Submit rating"}
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
