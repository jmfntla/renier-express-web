"use client";
import Link from "next/link";
import { useBookingUnsavedChanges } from "./use-booking-unsaved-changes";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { useOnline } from "@/features/auth/connectivity";
import { api, ClientError } from "@/lib/api/client";
import {
  addressInput,
  bookingCreated,
  dateOnly,
  intradayCreated,
  type AddressInput,
  type Capacity,
  type LocationSelection,
  type SavedAddress,
  type ShippingSettings,
} from "@/lib/api/shipping";
import {
  emptyParcel,
  prepareBooking,
  prepareIntraday,
  type BookingDraft,
} from "@/features/bookings/booking-draft";
import { useShippingSettings } from "@/components/address/location-picker-dialog";
import { Button } from "@/components/ui/button";
import { Field, RequiredKey } from "@/components/ui/form-controls";
import { Notice } from "@/components/ui/notice";
import { addDays, manilaToday, mobileNumber } from "@/lib/format";
import { BookingAddressField } from "./booking-address-field";
import { useTouchedFields } from "./use-touched-fields";
import { BookingSummary } from "./booking-summary";
import { BookingReview, BookingStepBar } from "./booking-review";
import { REVIEW_STEP, firstStepWithErrors, shownStepErrors, stepErrors } from "./booking-steps";
import {
  ParcelFields,
  PaymentFields,
  SaveOffer,
  ScheduleFields,
  Section,
  ServiceChoice,
} from "./booking-sections";
import {
  addressesFor,
  cutoffLabel,
  defaultPickup,
  FIELD_ORDER,
  initialDates,
  matchingSaved,
  latestPickup,
  settingsChange,
  toLocation,
  validateDraft,
  withPickupDate,
  type FieldErrors,
  type SaveChoice,
  type Service,
} from "./booking-rules";
import { handOffUnsaved } from "./booked-handoff";
import { focusAfterSubmit } from "./focus-after-submit";

const blankDraft: BookingDraft = {
  recipientName: "",
  recipientContact: "",
  itemDescription: "",
  pickupDate: "",
  deliveryDate: "",
  // Mobile sends Morning unless the member changes it.
  timeWindow: "morning",
  cod: false,
  itemAmount: "",
  ...emptyParcel,
};

/** Element to focus for a field with a problem. */
const fieldTargets: Record<keyof FieldErrors, string> = {
  service: "#service-scheduled",
  pickup: "#pickup-address, [aria-labelledby='pickup-address-label'] button",
  dropoff: "#delivery-address, [aria-labelledby='delivery-address-label'] button",
  recipientName: "#recipient-name",
  recipientContact: "#recipient-contact",
  itemDescription: "#item-description",
  lengthCm: "#parcel-length",
  widthCm: "#parcel-width",
  heightCm: "#parcel-height",
  weightKg: "#parcel-weight",
  handlingNotes: "#handling-notes",
  itemAmount: "#item-amount",
  pickupDate: "#pickup-date",
  deliveryDate: "#delivery-date",
  pickupLabel: "#pickup-label",
  recipientLabel: "#recipient-label",
  recipientNotes: "#recipient-notes",
};

/** Moves focus to the first field with a problem. */
function firstProblem(errors: FieldErrors) {
  const first = FIELD_ORDER.find((key) => errors[key]);
  return () => {
    if (!first) return;
    if (first === "handlingNotes")
      document
        .querySelector<HTMLDetailsElement>(".booking-section details")
        ?.setAttribute("open", "");
    focusAfterSubmit(document.querySelector<HTMLElement>(fieldTargets[first]));
  };
}

/** Handling instructions start open when the draft already has some. */
function handlingTouched(draft: BookingDraft) {
  return Boolean(draft.fragile || draft.keepUpright || draft.handlingNotes);
}

/**
 * Book a delivery in the app's four steps (create_booking_screen.dart):
 * Addresses, Parcel, Schedule and Review, with the summary beside them.
 * Next checks only the step on screen; Book checks every step and returns to
 * the first one with a problem. The booking is sent once; an unknown result
 * is never resent.
 */
export function BookingForm({ intradayEnabled }: { intradayEnabled: boolean }) {
  const member = useMember();
  const client = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const online = useOnline();
  const settings = useShippingSettings();
  const addresses = useQuery({
    queryKey: [member.id, "addresses"],
    queryFn: ({ signal }) => api<SavedAddress[]>("/api/customer/addresses", { signal }),
  });
  const saved = addresses.data ?? [];
  const sameDayClosedBySettings = settings.data?.isPastCutoff === true;
  const [sameDayRefused, setSameDayRefused] = useState(false);
  const sameDayClosed = sameDayClosedBySettings || sameDayRefused;
  const [service, setService] = useState<Service>(() =>
    intradayEnabled && params.get("service") === "same-day" ? "intraday" : "scheduled",
  );
  const [draft, setDraft] = useState<BookingDraft>(blankDraft);
  // The app's suggested names: "My Address" for a pickup, the recipient's name for a recipient.
  const [savePickup, setSavePickup] = useState<SaveChoice>({ save: false, label: "My Address" });
  const [saveRecipient, setSaveRecipient] = useState<SaveChoice>({ save: false, label: "" });
  const { onBlur, visibleErrors, submitPressHandlers } = useTouchedFields();
  const [step, setStep] = useState(0);
  // Back from the review after Edit: Next returns to the review ("Save and review").
  const [editingFromReview, setEditingFromReview] = useState(false);
  // Steps whose problems show at their fields: the member pressed Next or Book there.
  const [shownSteps, setShownSteps] = useState<ReadonlySet<number>>(() => new Set());
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const [extraErrors, setExtraErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [serviceMessage, setServiceMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [handlingOpen, setHandlingOpen] = useState(false);
  const lock = useRef(false);
  const [datesTouched, setDatesTouched] = useState(false);
  const formErrorRef = useRef<HTMLDivElement>(null);
  // Focus moves after the next render, once the fields are enabled again.
  const pendingFocus = useRef<(() => void) | null>(null);
  const [, setFocusRequests] = useState(0);
  useEffect(() => {
    if (submitting) return;
    const move = pendingFocus.current;
    pendingFocus.current = null;
    move?.();
  });
  function focusAfterRender(move: () => void) {
    pendingFocus.current = move;
    setFocusRequests((count) => count + 1);
  }
  const today = manilaToday();
  const disableGuard = useBookingUnsavedChanges(
    draft,
    service,
    intradayEnabled && params.get("service") === "same-day" ? "intraday" : "scheduled",
    savePickup,
    saveRecipient,
    settings.data,
    addresses.data,
    today,
  );

  // Dates start from the settings; they update when settings arrive, until the member changes them.
  // Dates start from the settings and follow them (and the service) until the
  // member changes a date. Adjusted while rendering, not in an effect.
  const datesKey = `${service}|${settings.data?.earliestBookablePickupDate ?? ""}`;
  const [shownDates, setShownDates] = useState("");
  if (!datesTouched && shownDates !== datesKey) {
    setShownDates(datesKey);
    const dates = initialDates(settings.data, today);
    setDraft((current) =>
      service === "intraday"
        ? { ...current, pickupDate: today, deliveryDate: current.deliveryDate || today }
        : { ...current, ...dates },
    );
  }

  // Mobile's saved pickup address, once, unless the member already chose one.
  const [pickupApplied, setPickupApplied] = useState(false);
  if (!pickupApplied && addresses.data) {
    setPickupApplied(true);
    const pickup = defaultPickup(addresses.data);
    if (pickup)
      setDraft((current) =>
        current.pickup ? current : { ...current, pickup: toLocation(pickup) },
      );
  }

  const capacity = useQuery({
    queryKey: [member.id, "capacity", draft.deliveryDate],
    enabled: service === "scheduled" && dateOnly.safeParse(draft.deliveryDate).success,
    queryFn: ({ signal }) =>
      api<Capacity>(`/api/customer/ai/capacity/${draft.deliveryDate}`, { signal }),
    staleTime: 15000,
  });

  function change<K extends keyof BookingDraft>(key: K, value: BookingDraft[K]) {
    if (key === "deliveryDate") setDatesTouched(true);
    setDraft((current) => ({ ...current, [key]: value }));
    setExtraErrors({});
  }

  const pickupSaved = matchingSaved(saved, draft.pickup, "pickup");
  const dropoffSaved = matchingSaved(saved, draft.dropoff, "delivery");
  const saves = {
    pickup: draft.pickup && !pickupSaved ? savePickup : undefined,
    recipient:
      draft.dropoff && !dropoffSaved
        ? { ...saveRecipient, label: saveRecipient.label || draft.recipientName }
        : undefined,
  };
  const liveErrors = validateDraft(draft, service, settings.data, saves, today, saved);
  // A date already known to be full stops Next on the Schedule step, not only Book.
  if (
    service === "scheduled" &&
    !liveErrors.deliveryDate &&
    (capacity.data?.remainingCapacity ?? 1) < 1
  )
    liveErrors.deliveryDate = "Fully booked. Choose another date.";
  const errors = {
    ...visibleErrors(liveErrors, false, {}),
    ...shownStepErrors(liveErrors, shownSteps),
    ...extraErrors,
  };
  const locked = submitting || uncertain;

  function chooseService(next: Service) {
    setService(next);
    setServiceMessage("");
  }

  function chooseDropoff(location: LocationSelection, from?: SavedAddress) {
    setExtraErrors({});
    setDraft((current) => ({
      ...current,
      dropoff: location,
      // A saved recipient fills the name and number, as in the app.
      recipientName: from?.personName ?? current.recipientName,
      recipientContact: from?.contactNumber ?? current.recipientContact,
    }));
  }

  function report(message: string) {
    setFormError(message);
    focusAfterRender(() => focusAfterSubmit(formErrorRef.current));
  }

  async function saveAddresses(orderId: string) {
    const pending: AddressInput[] = [];
    if (saves.pickup?.save && draft.pickup)
      pending.push(
        addressInput.parse({
          ...draft.pickup,
          label: saves.pickup.label.trim(),
          addressType: "sender",
          personName: member.fullName,
          contactNumber: member.contactNumber,
          isDefault: false,
        }),
      );
    if (saves.recipient?.save && draft.dropoff)
      pending.push(
        addressInput.parse({
          ...draft.dropoff,
          label: saves.recipient.label.trim() || draft.recipientName.trim(),
          addressType: "recipient",
          personName: draft.recipientName.trim(),
          contactNumber: draft.recipientContact.trim(),
          notes: saves.recipient.notes?.trim() || undefined,
          isDefault: false,
        }),
      );
    const failed: AddressInput[] = [];
    for (const address of pending) {
      try {
        await api("/api/customer/addresses", { method: "POST", body: address });
      } catch {
        // No automatic retry: the order page offers "Save address".
        failed.push(address);
      }
    }
    if (pending.length) void client.invalidateQueries({ queryKey: [member.id, "addresses"] });
    handOffUnsaved(orderId, failed);
  }

  function showStep(next: number, editing: boolean) {
    setStep(next);
    setEditingFromReview(editing);
    focusAfterRender(() => focusAfterSubmit(stepHeading.current));
  }

  /** Shows a step's problems and moves focus to the first one. */
  function showProblems(on: number, problems: FieldErrors, editing: boolean) {
    flushSync(() => {
      setShownSteps((current) => new Set(current).add(on));
      setStep(on);
      setEditingFromReview(editing);
      if (problems.handlingNotes) setHandlingOpen(true);
    });
    firstProblem(problems)();
  }

  function next() {
    const problems = stepErrors(liveErrors, step);
    if (Object.keys(problems).length) {
      showProblems(step, problems, editingFromReview);
      return;
    }
    showStep(editingFromReview ? REVIEW_STEP : step + 1, false);
  }

  function back() {
    if (locked || step === 0) return;
    showStep(step - 1, false);
  }

  async function submit() {
    if (lock.current || uncertain) return;
    setFormError("");
    setServiceMessage("");
    const firstStep = firstStepWithErrors(liveErrors);
    if (firstStep !== undefined) {
      // Commit errors before focusing, while still in the submit gesture.
      showProblems(firstStep, stepErrors(liveErrors, firstStep), true);
      return;
    }
    lock.current = true;
    setSubmitting(true);
    let sent = false;
    try {
      const seen = settings.data;
      const latest = await api<ShippingSettings>("/api/customer/settings");
      client.setQueryData([member.id, "shipping-settings"], latest);
      const changed = seen && settingsChange(seen, latest);
      if (changed) {
        report(`${changed} Check the summary, then book again.`);
        return;
      }
      if (service === "scheduled") {
        const slots = await api<Capacity>(`/api/customer/ai/capacity/${draft.deliveryDate}`);
        client.setQueryData([member.id, "capacity", draft.deliveryDate], slots);
        if (slots.remainingCapacity < 1) {
          const full = { deliveryDate: "Fully booked. Choose another date." };
          setExtraErrors(full);
          setStep(2);
          setEditingFromReview(true);
          focusAfterRender(firstProblem(full));
          return;
        }
      }
      const body =
        service === "intraday" ? prepareIntraday(draft, latest) : prepareBooking(draft, latest);
      sent = true;
      const response = await api(
        service === "intraday" ? "/api/customer/bookings/intraday" : "/api/customer/bookings",
        { method: "POST", body },
      );
      const created =
        service === "intraday"
          ? intradayCreated.parse(response).order
          : bookingCreated.parse(response);
      void client.invalidateQueries({ queryKey: [member.id, "orders"] });
      void client.invalidateQueries({ queryKey: [member.id, "capacity"] });
      await saveAddresses(created.id);
      disableGuard(() =>
        router.push(`/member/bookings/${encodeURIComponent(created.id)}?booked=1`),
      );
    } catch (e) {
      const unknown = sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500);
      if (unknown) {
        setUncertain(true);
        report("");
        return;
      }
      const message = (e as Error).message;
      if (
        sent &&
        service === "intraday" &&
        e instanceof ClientError &&
        [400, 409].includes(e.status)
      ) {
        // No order exists. Switch to a scheduled pickup with the form kept;
        // the member books it themselves (mobile _applyIntradayRefusal).
        if (e.status === 400) setSameDayRefused(true);
        setService("scheduled");
        setDatesTouched(false);
        setServiceMessage(message);
        setStep(0);
        setEditingFromReview(true);
        focusAfterRender(() =>
          focusAfterSubmit(document.querySelector<HTMLElement>("#service-scheduled")),
        );
        return;
      }
      if (/capacity|fully booked/i.test(message)) {
        const full = { deliveryDate: message };
        setExtraErrors(full);
        setStep(2);
        setEditingFromReview(true);
        focusAfterRender(firstProblem(full));
        return;
      }
      report(message);
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  const cutoff = settings.data ? cutoffLabel(settings.data.cutoffTime) : "8:00 PM";
  const earliest = settings.data?.earliestBookablePickupDate ?? addDays(today, 1);
  const latest = latestPickup(settings.data, today);
  const showHandling = handlingOpen || handlingTouched(draft) || Boolean(errors.handlingNotes);

  const nextLabel =
    step === REVIEW_STEP
      ? service === "intraday"
        ? "Send pickup request"
        : "Book delivery"
      : editingFromReview
        ? "Save and review"
        : "Next";

  return (
    <div className="page booking">
      <div className="page-head">
        <div>
          <h1 id="booking-heading">Book a delivery</h1>
          {step < REVIEW_STEP && <RequiredKey />}
        </div>
      </div>
      <BookingStepBar step={step} headingRef={stepHeading} />
      <div className="booking-layout">
        <form
          id="booking-form"
          className="booking-form"
          noValidate
          aria-labelledby="booking-heading booking-step-title"
          onSubmit={(event) => {
            event.preventDefault();
            if (step === REVIEW_STEP) void submit();
            else next();
          }}
        >
          {uncertain && (
            <div ref={formErrorRef} tabIndex={-1}>
              <Notice tone="warning" title="We couldn't confirm whether your booking went through.">
                <p>
                  Check the{" "}
                  <Link className="text-link" href="/member/orders">
                    Orders page
                  </Link>{" "}
                  before booking again.
                </p>
              </Notice>
            </div>
          )}
          {formError && !uncertain && (
            <div ref={formErrorRef} tabIndex={-1}>
              <Notice tone="danger">
                <p>{formError}</p>
              </Notice>
            </div>
          )}
          {settings.isError && (
            <Notice tone="warning" live={false}>
              <p>The delivery fee could not be loaded. It is checked again when you book.</p>
            </Notice>
          )}
          {step === 0 && (
            <>
              {intradayEnabled && (
                <ServiceChoice
                  service={service}
                  onChange={chooseService}
                  sameDayClosed={sameDayClosed}
                  cutoff={cutoff}
                  message={serviceMessage}
                  disabled={locked}
                />
              )}
              <Section title="Pickup">
                <BookingAddressField
                  field="pickup"
                  onBlur={onBlur}
                  id="pickup-address"
                  leg="pickup"
                  label="Pickup address"
                  value={draft.pickup}
                  savedLabel={pickupSaved?.label}
                  saved={addressesFor(saved, "pickup")}
                  error={errors.pickup}
                  disabled={locked}
                  hint={
                    addresses.isPending
                      ? "Loading saved addresses…"
                      : `Sender: ${member.fullName} · ${mobileNumber(member.contactNumber)}`
                  }
                  onChoose={(location) => {
                    setExtraErrors({});
                    setDraft((current) => ({ ...current, pickup: location }));
                  }}
                />
                {saves.pickup && (
                  <SaveOffer
                    kind="pickup"
                    choice={savePickup}
                    onChange={setSavePickup}
                    errors={errors}
                    onBlur={onBlur}
                    disabled={locked}
                  />
                )}
              </Section>
              <Section title="Recipient">
                <BookingAddressField
                  field="dropoff"
                  onBlur={onBlur}
                  id="delivery-address"
                  leg="delivery"
                  label="Delivery address"
                  value={draft.dropoff}
                  savedLabel={dropoffSaved?.label}
                  saved={addressesFor(saved, "delivery")}
                  error={errors.dropoff}
                  disabled={locked}
                  onChoose={chooseDropoff}
                />
                <div className="field-row">
                  <Field
                    id="recipient-name"
                    label="Recipient name"
                    markRequired
                    autoComplete="off"
                    value={draft.recipientName}
                    disabled={locked}
                    error={errors.recipientName}
                    onBlur={(event) => onBlur("recipientName", event.target.value)}
                    onChange={(event) => change("recipientName", event.target.value)}
                  />
                  <Field
                    id="recipient-contact"
                    label="Recipient mobile"
                    markRequired
                    inputMode="tel"
                    autoComplete="off"
                    value={draft.recipientContact}
                    disabled={locked}
                    error={errors.recipientContact}
                    onBlur={(event) => onBlur("recipientContact", event.target.value)}
                    hint="Format: 09XXXXXXXXX"
                    onChange={(event) => change("recipientContact", event.target.value)}
                  />
                </div>
                {saves.recipient && (
                  <SaveOffer
                    kind="recipient"
                    choice={saves.recipient}
                    onChange={setSaveRecipient}
                    errors={errors}
                    onBlur={onBlur}
                    disabled={locked}
                  />
                )}
              </Section>
            </>
          )}
          {step === 1 && (
            <>
              <ParcelFields
                draft={draft}
                change={change}
                errors={errors}
                onBlur={onBlur}
                disabled={locked}
                open={showHandling}
                onToggle={setHandlingOpen}
              />
              <PaymentFields
                draft={draft}
                change={change}
                errors={errors}
                onBlur={onBlur}
                disabled={locked}
              />
            </>
          )}
          {step === 2 && (
            <ScheduleFields
              draft={draft}
              service={service}
              errors={errors}
              onBlur={onBlur}
              disabled={locked}
              earliest={service === "scheduled" ? earliest : today}
              latest={latest}
              cutoff={cutoff}
              capacity={service === "scheduled" ? capacity : undefined}
              onPickupDate={(value) => {
                setDatesTouched(true);
                setDraft((current) => withPickupDate(current, value));
              }}
              change={change}
            />
          )}
          {step === REVIEW_STEP && (
            <BookingReview
              draft={draft}
              service={service}
              settings={settings.data}
              sender={{ name: member.fullName, contactNumber: member.contactNumber }}
              pickupLabel={pickupSaved?.label}
              dropoffLabel={dropoffSaved?.label}
              saves={saves}
              serviceMessage={serviceMessage}
              disabled={locked}
              onEdit={(target) => showStep(target, true)}
            />
          )}
          <div className="booking-actions">
            {step > 0 && (
              <Button variant="secondary" disabled={locked} onClick={back}>
                Back
              </Button>
            )}
            <Button
              {...submitPressHandlers}
              type="submit"
              busy={submitting}
              busyLabel={service === "intraday" ? "Sending…" : "Booking…"}
              disabled={locked || (step === REVIEW_STEP && !online)}
            >
              {nextLabel}
            </Button>
          </div>
          {step === REVIEW_STEP && !online && (
            <p className="muted type-small booking-offline">You&apos;re offline.</p>
          )}
        </form>
        <BookingSummary
          draft={draft}
          service={service}
          settings={settings.data}
          pickupLabel={pickupSaved?.label}
          mapOnly={step === REVIEW_STEP}
        />
      </div>
    </div>
  );
}
