"use client";
import type { ReactNode } from "react";
import {
  convertWeightText,
  type BookingDraft,
  type WeightUnit,
} from "@/features/bookings/booking-draft";
import type { Capacity } from "@/lib/api/shipping";
import { Field, SelectField, TextAreaField } from "@/components/ui/form-controls";
import { Icon } from "@/components/ui/icon";
import { LIMITS } from "@/lib/api/input-rules";
import { longDate } from "@/lib/format";
import { GRAM_LIMITS, type FieldErrors, type SaveChoice, type Service } from "./booking-rules";

import type { BookingFieldBlur } from "./use-touched-fields";

type Change = <K extends keyof BookingDraft>(key: K, value: BookingDraft[K]) => void;

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section className="card form-section booking-section" aria-labelledby={id}>
      <h3 id={id} className="type-section">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Scheduled or same-day, as two choice cards; same-day only when it is on. */
export function ServiceChoice({
  service,
  onChange,
  sameDayClosed,
  cutoff,
  message,
  disabled,
}: {
  service: Service;
  onChange: (service: Service) => void;
  sameDayClosed: boolean;
  cutoff: string;
  message?: string;
  disabled: boolean;
}) {
  return (
    <Section title="Service">
      <fieldset className="plain">
        <legend className="sr-only">Service</legend>
        <div className="choice-cards">
          <label className="choice-card" data-checked={service === "scheduled"}>
            <input
              id="service-scheduled"
              type="radio"
              name="service"
              checked={service === "scheduled"}
              disabled={disabled}
              aria-labelledby="service-scheduled-title"
              aria-describedby="service-scheduled-detail"
              onChange={() => onChange("scheduled")}
            />
            <span>
              <span id="service-scheduled-title" className="type-body-strong">
                Scheduled pickup
              </span>
              <span id="service-scheduled-detail" className="muted type-small">
                Choose a pickup and a delivery date.
              </span>
            </span>
          </label>
          <label
            className="choice-card"
            data-checked={service === "intraday"}
            data-disabled={sameDayClosed || undefined}
          >
            <input
              id="service-same-day"
              type="radio"
              name="service"
              checked={service === "intraday"}
              disabled={disabled || sameDayClosed}
              aria-labelledby="service-same-day-title"
              aria-describedby={
                message ? "service-same-day-detail same-day-message" : "service-same-day-detail"
              }
              onChange={() => onChange("intraday")}
            />
            <span>
              <span id="service-same-day-title" className="type-body-strong">
                Same-day pickup
              </span>
              <span id="service-same-day-detail" className="muted type-small">
                {sameDayClosed
                  ? `Same-day pickup closes at ${cutoff} (Philippine time). Book a scheduled pickup.`
                  : `A nearby rider collects it today. Closes at ${cutoff}.`}
              </span>
            </span>
          </label>
        </div>
      </fieldset>
      {message && (
        <p id="same-day-message" className="field-error" role="alert">
          {message}
        </p>
      )}
    </Section>
  );
}

/** What is inside, then optional size, weight and handling behind one disclosure. */
export function ParcelFields({
  draft,
  change,
  errors,
  onBlur,
  disabled,
  open,
  onToggle,
}: {
  draft: BookingDraft;
  change: Change;
  errors: FieldErrors;
  onBlur: BookingFieldBlur;
  disabled: boolean;
  open: boolean;
  onToggle: (open: boolean) => void;
}) {
  const count = draft.itemDescription.length;
  return (
    <Section title="Parcel">
      <Field
        id="item-description"
        label="What are you sending?"
        markRequired
        maxLength={LIMITS.itemDescription.max}
        value={draft.itemDescription}
        disabled={disabled}
        error={errors.itemDescription}
        onBlur={(event) => onBlur("itemDescription", event.target.value)}
        hint={count > 400 ? `${count}/${LIMITS.itemDescription.max}` : undefined}
        onChange={(event) => change("itemDescription", event.target.value)}
      />
      <div className="field-row dimension-row">
        {(
          [
            ["lengthCm", "Length (cm)", "parcel-length"],
            ["widthCm", "Width (cm)", "parcel-width"],
            ["heightCm", "Height (cm)", "parcel-height"],
          ] as const
        ).map(([key, label, id]) => (
          <Field
            key={key}
            id={id}
            label={label}
            markRequired
            inputMode="decimal"
            value={draft[key]}
            disabled={disabled}
            error={errors[key]}
            onBlur={(event) => onBlur(key, event.target.value)}
            onChange={(event) => change(key, event.target.value)}
          />
        ))}
      </div>
      <div className="weight-row">
        <Field
          id="parcel-weight"
          label={`Weight (${draft.weightUnit})`}
          markRequired
          inputMode={draft.weightUnit === "g" ? "numeric" : "decimal"}
          placeholder={draft.weightUnit === "g" ? "850" : "1.5"}
          value={draft.weight}
          disabled={disabled}
          error={errors.weightKg}
          onBlur={(event) => onBlur("weightKg", event.target.value)}
          onChange={(event) => change("weight", event.target.value)}
          labelAction={
            <WeightUnitChoice
              unit={draft.weightUnit}
              disabled={disabled}
              onChange={(unit) => {
                change("weight", convertWeightText(draft.weight, draft.weightUnit, unit));
                change("weightUnit", unit);
              }}
            />
          }
        />
      </div>
      <p className="field-hint" id="parcel-limits">
        Max {LIMITS.dimensionCm.max} x {LIMITS.dimensionCm.max} x {LIMITS.dimensionCm.max} cm, up to{" "}
        {draft.weightUnit === "g" ? `${GRAM_LIMITS.max} g` : `${LIMITS.weightKg.max} kg`}.
      </p>
      <details
        className="disclosure"
        open={open}
        onToggle={(event) => onToggle((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>
          Add handling instructions (optional)
          <Icon name="chevron" size={16} />
        </summary>
        <div className="form-section">
          <div className="check-row">
            <label className="check">
              <input
                type="checkbox"
                checked={draft.fragile}
                disabled={disabled}
                onChange={(event) => change("fragile", event.target.checked)}
              />
              Fragile
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.keepUpright}
                disabled={disabled}
                onChange={(event) => change("keepUpright", event.target.checked)}
              />
              Keep upright
            </label>
          </div>
          <TextAreaField
            id="handling-notes"
            label="Handling notes"
            optional
            rows={2}
            maxLength={LIMITS.notes}
            value={draft.handlingNotes}
            disabled={disabled}
            error={errors.handlingNotes}
            onBlur={(event) => onBlur("handlingNotes", event.target.value)}
            onChange={(event) => change("handlingNotes", event.target.value)}
          />
        </div>
      </details>
    </Section>
  );
}

/** Kilograms or grams, as in the app; switching converts what is typed. */
function WeightUnitChoice({
  unit,
  disabled,
  onChange,
}: {
  unit: WeightUnit;
  disabled: boolean;
  onChange: (unit: WeightUnit) => void;
}) {
  return (
    <div className="segmented weight-unit" role="group" aria-label="Weight unit">
      {(["kg", "g"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={unit === option}
          disabled={disabled}
          onClick={() => {
            if (option !== unit) onChange(option);
          }}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** Collect item payment on delivery: a switch, with the amount under it. */
export function PaymentFields({
  draft,
  change,
  errors,
  onBlur,
  disabled,
}: {
  draft: BookingDraft;
  change: Change;
  errors: FieldErrors;
  onBlur: BookingFieldBlur;
  disabled: boolean;
}) {
  return (
    <Section title="Payment">
      <div className="switch-row">
        <div>
          <label htmlFor="collect-payment" className="type-body-strong">
            Collect item payment on delivery
          </label>
          <p className="muted type-small" id="collect-payment-hint">
            The rider collects the amount from the recipient.
          </p>
        </div>
        <span className="switch">
          <input
            id="collect-payment"
            type="checkbox"
            role="switch"
            checked={draft.cod}
            disabled={disabled}
            aria-describedby="collect-payment-hint"
            onChange={(event) => change("cod", event.target.checked)}
          />
          <span className="switch-track" aria-hidden="true" />
        </span>
      </div>
      {draft.cod && (
        <Field
          id="item-amount"
          label="Item amount (₱)"
          markRequired
          inputMode="decimal"
          value={draft.itemAmount}
          disabled={disabled}
          error={errors.itemAmount}
          onBlur={(event) => onBlur("itemAmount", event.target.value)}
          onChange={(event) => change("itemAmount", event.target.value)}
        />
      )}
    </Section>
  );
}

/** Pickup and delivery dates (prefilled), capacity inline, and the delivery time. */
export function ScheduleFields({
  draft,
  service,
  errors,
  onBlur,
  disabled,
  earliest,
  latest,
  cutoff,
  capacity,
  onPickupDate,
  change,
}: {
  draft: BookingDraft;
  service: Service;
  errors: FieldErrors;
  onBlur: BookingFieldBlur;
  disabled: boolean;
  earliest: string;
  latest: string;
  cutoff: string;
  capacity?: { data?: Capacity; isFetching: boolean };
  onPickupDate: (value: string) => void;
  change: Change;
}) {
  const full = capacity?.data && capacity.data.remainingCapacity < 1;
  const deliveryError =
    errors.deliveryDate ?? (full ? "Fully booked. Choose another date." : undefined);
  return (
    <Section title="Schedule">
      <div className="field-row">
        {service === "scheduled" ? (
          <Field
            id="pickup-date"
            type="date"
            label="Pickup date"
            markRequired
            min={earliest}
            max={latest}
            value={draft.pickupDate}
            disabled={disabled}
            error={errors.pickupDate}
            onBlur={(event) => onBlur("pickupDate", event.target.value)}
            hint={`Bookings after ${cutoff} are picked up a day later.`}
            onChange={(event) => onPickupDate(event.target.value)}
          />
        ) : (
          <div className="field">
            <span className="field-label">Pickup</span>
            <p className="fixed-value">Today, {longDate(draft.pickupDate || earliest)}</p>
          </div>
        )}
        <Field
          id="delivery-date"
          type="date"
          label="Delivery date"
          markRequired
          min={service === "scheduled" ? draft.pickupDate || earliest : undefined}
          max={latest}
          value={draft.deliveryDate}
          disabled={disabled}
          error={deliveryError}
          onBlur={(event) => onBlur("deliveryDate", event.target.value)}
          hint={
            <>
              {draft.deliveryDate ? `${longDate(draft.deliveryDate)}. ` : ""}
              {!deliveryError && capacity?.data && (
                <span className="capacity-ok">Space available.</span>
              )}
              {!capacity?.data && capacity?.isFetching && "Checking space…"}
            </>
          }
          onChange={(event) => change("deliveryDate", event.target.value)}
        />
      </div>
      {service === "scheduled" && (
        <SelectField
          id="delivery-time"
          label="Delivery time"
          optional
          value={draft.timeWindow}
          disabled={disabled}
          onChange={(event) =>
            change("timeWindow", event.target.value as BookingDraft["timeWindow"])
          }
        >
          <option value="morning">Morning</option>
          <option value="afternoon">Afternoon</option>
          <option value="evening">Evening</option>
          <option value="">Any time</option>
        </SelectField>
      )}
    </Section>
  );
}

/** "Save this address" under an address that is not saved yet (mobile asks before submitting). */
export function SaveOffer({
  kind,
  choice,
  onChange,
  errors,
  onBlur,
  disabled,
}: {
  kind: "pickup" | "recipient";
  choice: SaveChoice;
  onChange: (choice: SaveChoice) => void;
  errors: FieldErrors;
  onBlur: BookingFieldBlur;
  disabled: boolean;
}) {
  const labelError = kind === "pickup" ? errors.pickupLabel : errors.recipientLabel;
  return (
    <div className="save-offer">
      <label className="check">
        <input
          type="checkbox"
          checked={choice.save}
          disabled={disabled}
          onChange={(event) => onChange({ ...choice, save: event.target.checked })}
        />
        {kind === "pickup" ? "Save pickup address" : "Save recipient"}
      </label>
      {choice.save && (
        <div className="save-offer-fields">
          <Field
            id={`${kind}-label`}
            label="Name for this address"
            markRequired
            maxLength={LIMITS.label}
            value={choice.label}
            disabled={disabled}
            error={labelError}
            onBlur={(event) =>
              onBlur(kind === "pickup" ? "pickupLabel" : "recipientLabel", event.target.value)
            }
            onChange={(event) => onChange({ ...choice, label: event.target.value })}
          />
          {kind === "recipient" && (
            <TextAreaField
              id="recipient-notes"
              label="Notes for the rider"
              optional
              rows={2}
              maxLength={LIMITS.notes}
              value={choice.notes ?? ""}
              disabled={disabled}
              error={errors.recipientNotes}
              onBlur={(event) => onBlur("recipientNotes", event.target.value)}
              onChange={(event) => onChange({ ...choice, notes: event.target.value })}
            />
          )}
        </div>
      )}
    </div>
  );
}
