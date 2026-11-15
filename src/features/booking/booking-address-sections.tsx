"use client";
import type { BookingDraft } from "@/features/bookings/booking-draft";
import type { LocationSelection, SavedAddress } from "@/lib/api/shipping";
import { Field } from "@/components/ui/form-controls";
import { BookingAddressField } from "./booking-address-field";
import { SaveOffer, Section } from "./booking-sections";
import type { FieldErrors, SaveChoice } from "./booking-rules";
import type { BookingFieldBlur } from "./use-touched-fields";

type Common = {
  draft: BookingDraft;
  errors: FieldErrors;
  onBlur: BookingFieldBlur;
  disabled: boolean;
  /** Saved addresses of this leg. */
  saved: SavedAddress[];
  /** The saved address's name when the chosen place is one. */
  savedLabel?: string;
  /** The save offer, shown only for a place that is not saved yet. */
  save?: SaveChoice;
  onSave: (choice: SaveChoice) => void;
};

/** The Addresses step's pickup: the address (a saved one preselected) and its save offer. */
export function PickupSection({
  draft,
  errors,
  onBlur,
  disabled,
  saved,
  savedLabel,
  save,
  onSave,
  hint,
  onChoose,
}: Common & { hint: string; onChoose: (location: LocationSelection) => void }) {
  return (
    <Section title="Pickup">
      <BookingAddressField
        field="pickup"
        onBlur={onBlur}
        id="pickup-address"
        leg="pickup"
        label="Pickup address"
        value={draft.pickup}
        savedLabel={savedLabel}
        saved={saved}
        error={errors.pickup}
        disabled={disabled}
        hint={hint}
        onChoose={onChoose}
      />
      {save && (
        <SaveOffer
          kind="pickup"
          choice={save}
          onChange={onSave}
          errors={errors}
          onBlur={onBlur}
          disabled={disabled}
        />
      )}
    </Section>
  );
}

/** The Addresses step's recipient: the delivery address, name and mobile, and the save offer. */
export function RecipientSection({
  draft,
  errors,
  onBlur,
  disabled,
  saved,
  savedLabel,
  save,
  onSave,
  onChoose,
  change,
}: Common & {
  onChoose: (location: LocationSelection, from?: SavedAddress) => void;
  change: (key: "recipientName" | "recipientContact", value: string) => void;
}) {
  return (
    <Section title="Recipient">
      <BookingAddressField
        field="dropoff"
        onBlur={onBlur}
        id="delivery-address"
        leg="delivery"
        label="Delivery address"
        value={draft.dropoff}
        savedLabel={savedLabel}
        saved={saved}
        error={errors.dropoff}
        disabled={disabled}
        onChoose={onChoose}
      />
      <div className="field-row">
        <Field
          id="recipient-name"
          label="Recipient name"
          markRequired
          autoComplete="off"
          value={draft.recipientName}
          disabled={disabled}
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
          disabled={disabled}
          error={errors.recipientContact}
          onBlur={(event) => onBlur("recipientContact", event.target.value)}
          hint="Format: 09XXXXXXXXX"
          onChange={(event) => change("recipientContact", event.target.value)}
        />
      </div>
      {save && (
        <SaveOffer
          kind="recipient"
          choice={save}
          onChange={onSave}
          errors={errors}
          onBlur={onBlur}
          disabled={disabled}
        />
      )}
    </Section>
  );
}
