"use client";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useEffect, useRef, useState } from "react";
import { api, ClientError } from "@/lib/api/client";
import { ratingInput } from "@/lib/api/order-actions";
import type { OrderDetail } from "@/lib/api/bookings";
import { Button } from "@/components/ui/button";
import { bookingPath, useOrderWrite } from "./use-order-write";

type Rating = NonNullable<OrderDetail["rating"]>;

export function Stars({ value }: { value: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {"★".repeat(value)}
      <span className="stars-empty">{"★".repeat(5 - value)}</span>
    </span>
  );
}

// Set while a rating is being sent, so the summary that replaces the form
// takes focus when it appears.
let focusSummaryOnMount = false;

/** The member's rating, shown once it exists. */
export function RatingSummary({ rating }: { rating: Rating }) {
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusSummaryOnMount) return;
    focusSummaryOnMount = false;
    summary.current?.focus();
  }, []);
  return (
    <div ref={summary} className="rating-summary" tabIndex={-1} id="rating-summary">
      <p>
        You rated this <Stars value={rating.stars} />
        <span className="sr-only">{rating.stars} of 5 stars</span>
      </p>
      {rating.comment && <p className="muted rating-comment">{rating.comment}</p>}
    </div>
  );
}

/**
 * Rate delivery, inline in the status block as mobile shows it: five stars in
 * one row (a radio group, so arrow keys move between them) and an optional
 * comment. Submit stays disabled until a star is chosen.
 */
export function RateDelivery({
  order,
  disabled,
  focusOnLoad,
}: {
  order: OrderDetail;
  disabled: boolean;
  focusOnLoad: boolean;
}) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const disableGuard = useUnsavedChanges(stars !== 0 || comment !== "");
  const first = useRef<HTMLInputElement>(null);
  const write = useOrderWrite(order);
  useEffect(() => {
    if (!focusOnLoad) return;
    first.current?.scrollIntoView({ block: "center" });
    first.current?.focus();
  }, [focusOnLoad]);

  async function submit() {
    if (!stars) return;
    const body = ratingInput.parse({ stars, ...(comment.trim() ? { comment } : {}) });
    focusSummaryOnMount = true;
    const { outcome } = await write.run<Rating>({
      verb: "rated",
      allowed: (fresh) =>
        fresh.currentStatus === "delivered" && fresh.canRate === true && !fresh.rating,
      send: async () => {
        const result = await api<Rating>(`${bookingPath(order.id)}/rating`, {
          method: "POST",
          body,
        });
        if (result.orderId !== order.id)
          throw new ClientError("The rating could not be confirmed.", 502);
        return result;
      },
      apply: (fresh, result) => ({ ...fresh, canRate: false, rating: result }),
      happened: (current) => Boolean(current.rating),
    });
    // The summary may already show, or appear when the order is read again.
    const shown = document.getElementById("rating-summary");
    if (outcome !== "done" || shown) focusSummaryOnMount = false;
    if (outcome === "done") {
      disableGuard();
      shown?.focus();
    }
  }

  return (
    <form
      className="rate-delivery"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <fieldset className="plain" disabled={disabled || write.busy}>
        <legend className="type-body-strong">How was your delivery?</legend>
        <div className="star-row" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="star-option" data-on={value <= stars}>
              <input
                ref={value === 1 ? first : undefined}
                type="radio"
                name="stars"
                value={value}
                checked={stars === value}
                onChange={() => setStars(value)}
                aria-label={`${value} of 5 stars`}
              />
              <span aria-hidden="true">★</span>
            </label>
          ))}
        </div>
        <div className="field">
          <label htmlFor="rating-comment">
            Comment <span className="optional-mark">(optional)</span>
          </label>
          <textarea
            id="rating-comment"
            rows={3}
            maxLength={500}
            value={comment}
            aria-describedby="rating-count"
            onChange={(event) => setComment(event.target.value)}
          />
          <small id="rating-count" className="field-hint">
            {comment.length}/500
          </small>
        </div>
      </fieldset>
      {write.error && (
        <p className="field-error" role="alert">
          {write.error}
        </p>
      )}
      <div className="button-row">
        <Button
          type="submit"
          disabled={disabled || !stars}
          busy={write.busy}
          busyLabel="Submitting…"
        >
          Submit rating
        </Button>
      </div>
    </form>
  );
}
