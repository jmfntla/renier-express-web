"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import {
  intradayCreated,
  bookingCreated,
  dateOnly,
  locationSchema,
  moneyCentavos,
  peso,
  type BookingCreated,
  type Capacity,
  type LocationSelection,
  type SavedAddress,
  type ShippingSettings,
} from "@/lib/api/shipping";
import { Field, FormMessage } from "@/components/ui/form-controls";
import { LocationField } from "@/features/addresses/location-picker";
import {
  prepareIntraday,
  contactError,
  prepareBooking,
  sameQuote,
  type BookingDraft,
  emptyParcel,
  parcelPayload,
} from "./booking-draft";
import { philippineToday } from "@/lib/api/order-actions";

import { ParcelLines } from "@/components/orders/parcel-lines";
import { IntradayProgress } from "./intraday-progress";
import { SaveBookedAddress } from "./save-booked-address";

const emptyDraft: BookingDraft = {
  recipientName: "",
  recipientContact: "",
  itemDescription: "",
  pickupDate: "",
  deliveryDate: "",
  timeWindow: "",
  cod: false,
  itemAmount: "",
  ...emptyParcel,
};
export function ScheduledBooking({ intradayEnabled = false }: { intradayEnabled?: boolean }) {
  const [mode, setMode] = useState<"scheduled" | "intraday">("scheduled");
  const [expiresAt, setExpiresAt] = useState<string>();
  const member = useMember(),
    client = useQueryClient();
  const [draft, setDraft] = useState<BookingDraft>(emptyDraft);
  const [step, setStep] = useState(1),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [uncertain, setUncertain] = useState(false);
  const [review, setReview] = useState<ShippingSettings>();
  const [created, setCreated] = useState<BookingCreated>();
  const [completedDraft, setCompletedDraft] = useState<BookingDraft>();
  const locked = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    errorPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (created) heading.current?.focus();
  }, [created]);
  const settings = useQuery({
    queryKey: [member.id, "shipping-settings"],
    queryFn: ({ signal }) => api<ShippingSettings>("/api/customer/settings", { signal }),
  });
  const addresses = useQuery({
    queryKey: [member.id, "addresses"],
    queryFn: ({ signal }) => api<SavedAddress[]>("/api/customer/addresses", { signal }),
  });
  const capacity = useQuery({
    queryKey: [member.id, "capacity", draft.deliveryDate],
    enabled:
      mode === "scheduled" &&
      dateOnly.safeParse(draft.deliveryDate).success &&
      step >= 2 &&
      !created,
    queryFn: ({ signal }) =>
      api<Capacity>(`/api/customer/ai/capacity/${draft.deliveryDate}`, { signal }),
    staleTime: 15000,
  });
  function change<K extends keyof BookingDraft>(key: K, value: BookingDraft[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }
  function report(message: string) {
    setError(message);
    requestAnimationFrame(() => errorPanel.current?.focus());
  }
  function go(next: number) {
    setStep(next);
    // This heading stays mounted across steps. Focus it before the next field
    // can receive input; a deferred frame can steal focus after typing starts.
    heading.current?.focus();
  }
  async function advance() {
    if (locked.current) return;
    setError("");
    if (step === 1) {
      const message = contactError(draft);
      if (message) {
        report(message);
        return;
      }
      go(2);
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      const current = await api<ShippingSettings>("/api/customer/settings");
      client.setQueryData([member.id, "shipping-settings"], current);
      if (mode === "intraday") prepareIntraday(draft, current);
      else {
        prepareBooking(draft, current);
        const slots = await api<Capacity>(`/api/customer/ai/capacity/${draft.deliveryDate}`);
        client.setQueryData([member.id, "capacity", draft.deliveryDate], slots);
        if (slots.date !== draft.deliveryDate || slots.remainingCapacity <= 0)
          throw new Error("This delivery date has no available capacity. Choose another date.");
      }
      setReview(current);
      go(3);
    } catch (e) {
      report((e as Error).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (locked.current || uncertain || created || !review) return;
    locked.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      // Always revalidate the live quote/cutoff/coverage before the one write attempt.
      const latest = await api<ShippingSettings>("/api/customer/settings");
      client.setQueryData([member.id, "shipping-settings"], latest);
      if (!sameQuote(review, latest)) {
        setReview(latest);
        report(
          "Delivery settings changed. Review the updated fee, dates and service area before submitting again.",
        );
        return;
      }
      const body =
        mode === "intraday" ? prepareIntraday(draft, latest) : prepareBooking(draft, latest);
      if (mode === "scheduled") {
        const slots = await api<Capacity>(`/api/customer/ai/capacity/${draft.deliveryDate}`);
        client.setQueryData([member.id, "capacity", draft.deliveryDate], slots);
        if (slots.date !== draft.deliveryDate || slots.remainingCapacity <= 0)
          throw new Error(
            "This delivery date has no available capacity. Go back and choose another date.",
          );
      }
      sent = true;
      const response = await api(
        mode === "intraday" ? "/api/customer/bookings/intraday" : "/api/customer/bookings",
        { method: "POST", body },
      );
      const sameDay = mode === "intraday" ? intradayCreated.parse(response).order : undefined;
      const result = sameDay ?? bookingCreated.parse(response);
      setExpiresAt(sameDay?.intradayExpiresAt);
      setCreated(result);
      setCompletedDraft(draft);
      setDraft(emptyDraft);
      void client.invalidateQueries({ queryKey: [member.id, "orders"] });
      void client.invalidateQueries({ queryKey: [member.id, "capacity"] });
      void client.invalidateQueries({ queryKey: [member.id, "unread"] });
      // The effect on `created` focuses the confirmation heading after it renders.
      // A deferred frame here could move focus away once the member starts typing.
    } catch (e) {
      const unknownResult =
        sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500);
      setUncertain(unknownResult);
      report(
        unknownResult
          ? "We could not confirm the result. Check your orders before trying again."
          : (e as Error).message,
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  if (created)
    return (
      <section className="card booking-success">
        <h1 ref={heading} tabIndex={-1}>
          {mode === "intraday" ? "Pickup request sent" : "Booking confirmed"}
        </h1>
        <p className="order-reference">{created.referenceCode}</p>
        {mode === "intraday" && completedDraft && (
          <dl className="detail-list">
            <dt>Pickup request</dt>
            <dd>Same day</dd>
            <dt>Requested delivery</dt>
            <dd>{completedDraft.deliveryDate}</dd>
          </dl>
        )}
        {mode === "intraday" && <IntradayProgress id={created.id} expiresAt={expiresAt} />}
        <dl className="detail-list">
          <dt>Item amount</dt>
          <dd>{peso(created.codAmount)}</dd>
          <dt>Delivery fee</dt>
          <dd>{peso(created.deliveryFeeAmount)}</dd>
          <dt>Total to collect</dt>
          <dd>{peso(created.totalCollectionAmount)}</dd>
        </dl>
        <div className="actions section-gap">
          <Link className="button" href={`/member/bookings/${encodeURIComponent(created.id)}`}>
            View booking
          </Link>
          <Link className="button secondary" href="/member/orders">
            Your orders
          </Link>
        </div>
        {completedDraft?.pickup && (
          <SaveBookedAddress
            category="sender"
            location={completedDraft.pickup}
            personName={member.fullName}
            contactNumber={member.contactNumber}
          />
        )}
        {completedDraft?.dropoff && (
          <SaveBookedAddress
            category="recipient"
            location={completedDraft.dropoff}
            personName={completedDraft.recipientName}
            contactNumber={completedDraft.recipientContact}
          />
        )}
      </section>
    );
  const quote = step === 3 ? review : settings.data;
  // The backend refuses same-day pickup after the daily cutoff; say so up front.
  const sameDayClosed = settings.data?.isPastCutoff === true && mode === "scheduled";
  const cents = draft.cod ? moneyCentavos(draft.itemAmount) : 0;
  return (
    <>
      <div className="page-heading">
        <h1 ref={heading} tabIndex={-1}>
          Book a delivery
        </h1>
        <Link className="text-link" href="/member/saved-addresses">
          Saved addresses
        </Link>
      </div>
      {intradayEnabled && (
        <fieldset className="plain-fieldset actions" disabled={busy || uncertain || step === 3}>
          <legend>Delivery option</legend>
          <label className="check-label">
            <input
              type="radio"
              name="booking-mode"
              checked={mode === "scheduled"}
              onChange={() => {
                setMode("scheduled");
                setError("");
                setReview(undefined);
              }}
            />
            Schedule a delivery
          </label>
          <label className="check-label">
            <input
              type="radio"
              name="booking-mode"
              disabled={sameDayClosed}
              aria-describedby={sameDayClosed ? "same-day-closed" : undefined}
              checked={mode === "intraday"}
              onChange={() => {
                setMode("intraday");
                setDraft((previous) => ({
                  ...previous,
                  deliveryDate: dateOnly.safeParse(previous.deliveryDate).success
                    ? previous.deliveryDate
                    : philippineToday(),
                }));
                setError("");
                setReview(undefined);
              }}
            />
            Request same-day pickup
          </label>
          {sameDayClosed && (
            <p id="same-day-closed" className="muted">
              Same-day pickup closes at the daily {settings.data?.cutoffTime} cutoff. Schedule a
              pickup instead.
            </p>
          )}
        </fieldset>
      )}
      <ol className="booking-steps" aria-label="Booking progress">
        {["Pickup and recipient", "Parcel and schedule", "Review"].map((name, index) => (
          <li aria-current={step === index + 1 ? "step" : undefined} key={name}>
            <span>{index + 1}</span>
            {name}
          </li>
        ))}
      </ol>
      {error && (
        <div ref={errorPanel} tabIndex={-1}>
          <FormMessage>{error}</FormMessage>
        </div>
      )}
      {uncertain && (
        <section className="card">
          <p>Your request may have been saved. This form will not resend it.</p>
          <Link className="button" href="/member/orders">
            Check your orders
          </Link>
        </section>
      )}
      <div className="booking-layout">
        <form
          className="card form-stack"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (step === 3) void submit();
            else void advance();
          }}
        >
          <fieldset disabled={busy || uncertain} className="plain-fieldset form-stack">
            {step === 1 && (
              <>
                <section>
                  <h2>Sender</h2>
                  <p>
                    {member.fullName}
                    <br />
                    {member.contactNumber}
                  </p>
                  <p className="muted">Pickup uses your account name and mobile number.</p>
                </section>
                {addresses.error && (
                  <FormMessage>
                    Saved addresses could not be loaded. Choose a location or{" "}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => addresses.refetch()}
                    >
                      retry saved addresses
                    </button>
                    .
                  </FormMessage>
                )}
                {addresses.isPending && <p role="status">Loading saved addresses...</p>}
                <BookingLocation
                  label="Pickup location"
                  category="sender"
                  addresses={addresses.data}
                  value={draft.pickup}
                  onChange={(value) => change("pickup", value)}
                />
                <BookingLocation
                  label="Recipient location"
                  category="recipient"
                  addresses={addresses.data}
                  value={draft.dropoff}
                  onChange={(value, saved) =>
                    setDraft((previous) => ({
                      ...previous,
                      dropoff: value,
                      ...(saved
                        ? {
                            recipientName: saved.personName ?? "",
                            recipientContact: saved.contactNumber ?? "",
                          }
                        : {}),
                    }))
                  }
                />
                <div className="form-grid">
                  <Field
                    id="recipient-name"
                    label="Recipient name"
                    autoComplete="off"
                    required
                    maxLength={100}
                    value={draft.recipientName}
                    onChange={(event) => change("recipientName", event.target.value)}
                  />
                  <Field
                    id="recipient-contact"
                    label="Recipient mobile number"
                    type="tel"
                    autoComplete="off"
                    required
                    maxLength={30}
                    value={draft.recipientContact}
                    onChange={(event) => change("recipientContact", event.target.value)}
                  />
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h2>Parcel and schedule</h2>
                <div className="field">
                  <label htmlFor="item-description">What are you sending?</label>
                  <textarea
                    id="item-description"
                    rows={3}
                    maxLength={500}
                    required
                    value={draft.itemDescription}
                    onChange={(event) => change("itemDescription", event.target.value)}
                  />
                </div>
                <fieldset className="plain-fieldset form-stack">
                  <legend>Parcel details (optional)</legend>
                  <p className="muted">Enter all three sides, or leave them blank.</p>
                  <div className="parcel-size">
                    {(
                      [
                        ["lengthCm", "Length (cm)"],
                        ["widthCm", "Width (cm)"],
                        ["heightCm", "Height (cm)"],
                        ["weightKg", "Weight (kg)"],
                      ] as const
                    ).map(([key, label]) => (
                      <Field
                        key={key}
                        id={`parcel-${key}`}
                        label={label}
                        inputMode="decimal"
                        maxLength={7}
                        value={draft[key]}
                        onChange={(event) => change(key, event.target.value)}
                      />
                    ))}
                  </div>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={draft.fragile}
                      onChange={(event) => change("fragile", event.target.checked)}
                    />
                    Fragile
                  </label>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={draft.keepUpright}
                      onChange={(event) => change("keepUpright", event.target.checked)}
                    />
                    Keep upright
                  </label>
                  <div className="field">
                    <label htmlFor="handling-notes">Handling notes</label>
                    <textarea
                      id="handling-notes"
                      rows={2}
                      maxLength={300}
                      value={draft.handlingNotes}
                      onChange={(event) => change("handlingNotes", event.target.value)}
                    />
                  </div>
                </fieldset>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={draft.cod}
                    onChange={(event) => change("cod", event.target.checked)}
                  />
                  Collect payment for the item on delivery
                </label>
                {draft.cod && (
                  <Field
                    id="item-amount"
                    label="Item amount (PHP)"
                    inputMode="decimal"
                    maxLength={14}
                    value={draft.itemAmount}
                    onChange={(event) => change("itemAmount", event.target.value)}
                  />
                )}
                <p className="muted">
                  The delivery fee is collected even when no item payment is due.
                </p>
                {mode === "scheduled" ? (
                  <>
                    {settings.data && (
                      <p>
                        Earliest pickup: {settings.data.earliestBookablePickupDate}. Daily cutoff:{" "}
                        {settings.data.cutoffTime} Philippine time.
                      </p>
                    )}
                    <div className="form-grid">
                      <Field
                        id="pickup-date"
                        label="Pickup date"
                        type="date"
                        min={settings.data?.earliestBookablePickupDate}
                        required
                        value={draft.pickupDate}
                        onChange={(event) => change("pickupDate", event.target.value)}
                      />
                      <Field
                        id="delivery-date"
                        label="Delivery date"
                        type="date"
                        min={draft.pickupDate || settings.data?.earliestBookablePickupDate}
                        required
                        value={draft.deliveryDate}
                        onChange={(event) => change("deliveryDate", event.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="time-window">Preferred time window</label>
                      <select
                        id="time-window"
                        value={draft.timeWindow}
                        onChange={(event) =>
                          change("timeWindow", event.target.value as BookingDraft["timeWindow"])
                        }
                      >
                        <option value="">No preference</option>
                        <option value="morning">Morning</option>
                        <option value="afternoon">Afternoon</option>
                        <option value="evening">Evening</option>
                      </select>
                    </div>
                    {capacity.isFetching && <p role="status">Checking delivery capacity...</p>}
                    {capacity.error && (
                      <FormMessage>
                        Capacity could not be checked.{" "}
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => capacity.refetch()}
                        >
                          Retry capacity
                        </button>
                      </FormMessage>
                    )}
                    {capacity.data && (
                      <p role="status">
                        {capacity.data.remainingCapacity} delivery slots currently available.
                        Availability is confirmed when you submit.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <Field
                      id="delivery-date"
                      label="Delivery date"
                      type="date"
                      min={philippineToday()}
                      required
                      value={draft.deliveryDate}
                      onChange={(event) => change("deliveryDate", event.target.value)}
                    />
                    <p>
                      A nearby rider with a recent location must accept the pickup request within 10
                      minutes. Availability and the daily cutoff are checked when you submit. If the
                      request is declined or expires, pickup moves to the next day while the
                      delivery date is kept when possible.
                    </p>
                  </>
                )}
              </>
            )}
            {step === 3 && (
              <>
                <h2>Review your booking</h2>
                <section>
                  <h3>Pickup</h3>
                  <p>
                    {member.fullName} · {member.contactNumber}
                  </p>
                  <p>{draft.pickup?.formattedAddress}</p>
                  <p>{mode === "intraday" ? "Same-day request" : draft.pickupDate}</p>
                </section>
                <section>
                  <h3>Recipient</h3>
                  <p>
                    {draft.recipientName} · {draft.recipientContact}
                  </p>
                  <p>{draft.dropoff?.formattedAddress}</p>
                  <p>
                    {mode === "intraday"
                      ? `${draft.deliveryDate} · Pickup subject to rider acceptance`
                      : `${draft.deliveryDate} · ${draft.timeWindow || "No time preference"}`}
                  </p>
                </section>
                <section>
                  <h3>Parcel</h3>
                  <p className="address-notes">{draft.itemDescription}</p>
                  <ParcelLines parcel={reviewParcel(draft)} />
                </section>
              </>
            )}
            {step > 1 && quote && (
              <div className="mobile-booking-total">
                <span>Delivery fee: {peso(quote.deliveryFeePhp)}</span>
                <strong>
                  Total to collect:{" "}
                  {cents === undefined
                    ? "Enter a valid amount"
                    : peso((cents + Math.round(quote.deliveryFeePhp * 100)) / 100)}
                </strong>
              </div>
            )}
            <div className="actions">
              {step > 1 && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setError("");
                    go(step - 1);
                  }}
                >
                  Back
                </button>
              )}
              <button type="submit" className="button" disabled={busy || uncertain}>
                {busy
                  ? "Please wait..."
                  : step === 3
                    ? mode === "intraday"
                      ? "Send pickup request"
                      : "Confirm booking"
                    : step === 2
                      ? "Review booking"
                      : "Continue"}
              </button>
            </div>
          </fieldset>
        </form>
        <aside className="card booking-summary" aria-label="Collection summary">
          <h2>Total to collect</h2>
          {settings.isPending && <p role="status">Loading delivery fee...</p>}
          {settings.error && (
            <FormMessage>
              Delivery settings could not be refreshed.{" "}
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => settings.refetch()}
              >
                Retry settings
              </button>
            </FormMessage>
          )}
          {quote && (
            <>
              <dl className="detail-list">
                <dt>Item amount</dt>
                <dd>{cents === undefined ? "Enter a valid amount" : peso(cents / 100)}</dd>
                <dt>Delivery fee</dt>
                <dd>{peso(quote.deliveryFeePhp)}</dd>
                <dt>Total</dt>
                <dd>
                  {cents === undefined
                    ? "Unavailable"
                    : peso((cents + Math.round(quote.deliveryFeePhp * 100)) / 100)}
                </dd>
              </dl>
              <p className="muted">
                Collected from the recipient. The fee and availability are checked again before
                booking.
              </p>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

function BookingLocation({
  label,
  category,
  addresses,
  value,
  onChange,
}: {
  label: string;
  category: "sender" | "recipient";
  addresses?: SavedAddress[];
  value?: LocationSelection;
  onChange: (value?: LocationSelection, saved?: SavedAddress) => void;
}) {
  const [choice, setChoice] = useState(""),
    [version, setVersion] = useState(0);
  return (
    <section className="form-stack">
      <div className="field">
        <label htmlFor={`saved-${category}`}>
          Saved {category === "sender" ? "pickup" : "recipient"} address
        </label>
        <select
          id={`saved-${category}`}
          value={choice}
          onChange={(event) => {
            setChoice(event.target.value);
            setVersion((previous) => previous + 1);
            const selected = addresses?.find((address) => address.id === event.target.value);
            onChange(selected ? locationSchema.parse(selected) : undefined, selected);
          }}
        >
          <option value="">Choose a saved address or select a location below</option>
          {addresses
            ?.filter((address) => (address.addressType ?? "sender") === category)
            .map((address) => (
              <option key={address.id} value={address.id}>
                {address.label}
                {address.isDefault ? " (default)" : ""}
              </option>
            ))}
        </select>
      </div>
      <LocationField
        key={version}
        label={label}
        value={value}
        onChange={(location) => {
          setChoice("");
          onChange(location);
        }}
      />
    </section>
  );
}

// Parcel details for the review step, using the same text as the order page.
function reviewParcel(draft: BookingDraft) {
  try {
    return parcelPayload(draft);
  } catch {
    return {};
  }
}
