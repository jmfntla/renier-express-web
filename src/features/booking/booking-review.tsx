"use client";
import type { ReactNode, Ref } from "react";
import { weightLabel, type BookingDraft } from "@/features/bookings/booking-draft";
import { moneyCentavos, type ShippingSettings } from "@/lib/api/shipping";
import { timeWindowLabel } from "@/lib/api/order-status";
import { Button } from "@/components/ui/button";
import { longDate, mobileNumber, money } from "@/lib/format";
import { BOOKING_STEPS } from "./booking-steps";
import type { SaveChoice, Service } from "./booking-rules";

/**
 * The step header (mobile BookingStepHeader): "Step 2 of 4: Parcel", a bar
 * filled up to the current step, and the four step names. The heading takes
 * focus when the step changes.
 */
export function BookingStepBar({
  step,
  headingRef,
}: {
  step: number;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="booking-steps">
      <h2 id="booking-step-title" ref={headingRef} tabIndex={-1} className="type-heading-2">
        Step {step + 1} of {BOOKING_STEPS.length}: {BOOKING_STEPS[step]}
      </h2>
      <div className="booking-step-track" aria-hidden="true">
        {BOOKING_STEPS.map((title, index) => (
          <span key={title} data-done={index <= step || undefined} />
        ))}
      </div>
      <ol className="booking-step-list" aria-label="Booking steps">
        {BOOKING_STEPS.map((title, index) => (
          <li key={title} aria-current={index === step ? "step" : undefined}>
            {index + 1}. {title}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ReviewCard({
  title,
  editLabel,
  onEdit,
  disabled,
  children,
}: {
  title: string;
  editLabel: string;
  onEdit: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const id = `review-${title.toLowerCase()}`;
  return (
    <section className="card review-card" aria-labelledby={id}>
      <div className="review-card-head">
        <h3 id={id} className="type-section">
          {title}
        </h3>
        <Button variant="text" small disabled={disabled} onClick={onEdit}>
          {editLabel}
        </Button>
      </div>
      <dl className="facts review-facts">{children}</dl>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const yesNo = (value: boolean) => (value ? "Yes" : "No");

/**
 * The review step (mobile _reviewFields): every value about to be sent, in
 * the three groups the member filled in, each with a way back to its step,
 * then the fee and what the recipient pays.
 */
export function BookingReview({
  draft,
  service,
  settings,
  sender,
  pickupLabel,
  dropoffLabel,
  saves,
  serviceMessage,
  disabled,
  onEdit,
}: {
  draft: BookingDraft;
  service: Service;
  settings?: ShippingSettings;
  sender: { name: string; contactNumber: string };
  pickupLabel?: string;
  dropoffLabel?: string;
  saves: { pickup?: SaveChoice; recipient?: SaveChoice };
  serviceMessage?: string;
  disabled: boolean;
  onEdit: (step: number) => void;
}) {
  const fee = settings?.deliveryFeePhp;
  const centavos = draft.cod ? (moneyCentavos(draft.itemAmount) ?? 0) : 0;
  const total = fee === undefined ? undefined : (Math.round(fee * 100) + centavos) / 100;
  const handlingNotes = draft.handlingNotes.trim();
  return (
    <div className="booking-review">
      <ReviewCard
        title="Addresses"
        editLabel="Edit addresses"
        disabled={disabled}
        onEdit={() => onEdit(0)}
      >
        <Fact label="Service">
          {service === "intraday" ? "Same-day pickup" : "Scheduled pickup"}
        </Fact>
        <Fact label="Sender">
          {sender.name} · {mobileNumber(sender.contactNumber)}
        </Fact>
        <Fact label="Pickup address">
          {[pickupLabel, draft.pickup?.formattedAddress].filter(Boolean).join(" · ")}
        </Fact>
        {saves.pickup?.save && <Fact label="Save as">{saves.pickup.label.trim()}</Fact>}
        <Fact label="Recipient">
          {draft.recipientName.trim()} · {mobileNumber(draft.recipientContact.trim())}
        </Fact>
        <Fact label="Delivery address">
          {[dropoffLabel, draft.dropoff?.formattedAddress].filter(Boolean).join(" · ")}
        </Fact>
        {saves.recipient?.save && (
          <Fact label="Save as">{saves.recipient.label.trim() || draft.recipientName.trim()}</Fact>
        )}
        {saves.recipient?.save && saves.recipient.notes?.trim() && (
          <Fact label="Notes for the rider">{saves.recipient.notes.trim()}</Fact>
        )}
        {serviceMessage && <Fact label="Same-day pickup">{serviceMessage}</Fact>}
      </ReviewCard>
      <ReviewCard
        title="Parcel"
        editLabel="Edit parcel"
        disabled={disabled}
        onEdit={() => onEdit(1)}
      >
        <Fact label="Item">{draft.itemDescription.trim()}</Fact>
        <Fact label="Size">
          {draft.lengthCm.trim()} x {draft.widthCm.trim()} x {draft.heightCm.trim()} cm
        </Fact>
        <Fact label="Weight">{weightLabel(draft)}</Fact>
        <Fact label="Fragile">{yesNo(draft.fragile)}</Fact>
        <Fact label="Keep upright">{yesNo(draft.keepUpright)}</Fact>
        {handlingNotes && <Fact label="Handling notes">{handlingNotes}</Fact>}
        <Fact label="Collect item payment">{yesNo(draft.cod)}</Fact>
        {draft.cod && <Fact label="Item amount">{money(centavos / 100)}</Fact>}
      </ReviewCard>
      <ReviewCard
        title="Schedule"
        editLabel="Edit schedule"
        disabled={disabled}
        onEdit={() => onEdit(2)}
      >
        <Fact label="Pickup">
          {service === "intraday"
            ? `Today, ${longDate(draft.pickupDate)}`
            : longDate(draft.pickupDate)}
        </Fact>
        <Fact label="Delivery">{longDate(draft.deliveryDate)}</Fact>
        {service === "scheduled" && (
          <Fact label="Delivery time">{timeWindowLabel(draft.timeWindow)}</Fact>
        )}
      </ReviewCard>
      <section className="card review-money" aria-label="Payment">
        <dl className="summary-money">
          <div>
            <dt>Delivery fee</dt>
            <dd>{fee === undefined ? "Checked when you book" : money(fee)}</dd>
          </div>
          {draft.cod && (
            <div>
              <dt>Item amount</dt>
              <dd>{money(centavos / 100)}</dd>
            </div>
          )}
          <div className="summary-total">
            <dt>Recipient pays</dt>
            <dd>{total === undefined ? "Checked when you book" : money(total)}</dd>
          </div>
        </dl>
        <p className="muted type-small">Paid by the recipient on delivery.</p>
      </section>
    </div>
  );
}
