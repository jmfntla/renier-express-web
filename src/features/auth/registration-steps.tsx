"use client";
import Link from "next/link";
import Image from "next/image";
import { useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { joinRegistrationName, passwordChecks } from "@/lib/api/input-rules";
import { supportContacts } from "@/lib/content/support-contacts";
import { mobileNumber } from "@/lib/format";
import { useMediaQuery } from "@/lib/browser/media";
import { Button } from "@/components/ui/button";
import { Field, PasswordField, PasswordRules } from "@/components/ui/form-controls";
import { Icon } from "@/components/ui/icon";
import { fileSize } from "./id-photo";

import type { RegistrationValues } from "./registration-values";
export type { RegistrationValues } from "./registration-values";

export type ChosenPhoto = { file: File; name: string; preview: string };
type Form = UseFormReturn<RegistrationValues>;

export const STEP_NAMES = ["Your details", "Password", "Verify membership", "Review and submit"];

/** "Step 2 of 4 · Password" and four bars. */
export function StepProgress({ step }: { step: number }) {
  return (
    <div className="step-progress">
      <p className="muted type-small">
        Step {step} of {STEP_NAMES.length} ·{" "}
        <span className="step-progress-name">{STEP_NAMES[step - 1]}</span>
      </p>
      <div className="step-progress-bars" aria-hidden="true">
        {STEP_NAMES.map((name, index) => (
          <span key={name} data-done={index < step || undefined} />
        ))}
      </div>
    </div>
  );
}

export function DetailsStep({ form }: { form: Form }) {
  const errors = form.formState.errors;
  return (
    <>
      <div className="field-row registration-names">
        <Field
          id="firstName"
          label="First name"
          markRequired
          autoComplete="given-name"
          hint="Include your middle name here if you use one."
          error={errors.firstName?.message}
          {...form.register("firstName")}
        />
        <Field
          id="lastName"
          label="Last name"
          markRequired
          autoComplete="family-name"
          error={errors.lastName?.message}
          {...form.register("lastName")}
        />
      </div>
      <Field
        id="contactNumber"
        label="Mobile number"
        markRequired
        type="tel"
        autoComplete="tel"
        hint="11 digits, starting with 09."
        error={errors.contactNumber?.message}
        {...form.register("contactNumber")}
      />
      <Field
        id="email"
        label="Email"
        markRequired
        type="email"
        autoComplete="email"
        hint="We send your confirmation and password reset codes here."
        error={errors.email?.message}
        {...form.register("email")}
      />
    </>
  );
}

export function PasswordStep({
  form,
  password,
  confirmation,
  mismatch,
  onConfirmation,
}: {
  form: Form;
  password: string;
  confirmation: string;
  mismatch: string;
  onConfirmation: (value: string) => void;
}) {
  const matches = confirmation !== "" && confirmation === password;
  return (
    <>
      <PasswordField
        id="password"
        label="Password"
        markRequired
        autoComplete="new-password"
        hint={<PasswordRules id="password-rules" rules={passwordChecks(password)} />}
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <PasswordField
        id="confirm-password"
        label="Confirm password"
        toggleName="confirmation"
        markRequired
        autoComplete="new-password"
        value={confirmation}
        error={mismatch}
        hint={matches ? "Passwords match" : undefined}
        onChange={(event) => onConfirmation(event.target.value)}
      />
    </>
  );
}

export function MembershipStep({
  form,
  photo,
  preparing,
  photoError,
  onChoose,
  onRemove,
}: {
  form: Form;
  photo?: ChosenPhoto;
  preparing: boolean;
  photoError: string;
  onChoose: (file?: File) => void;
  onRemove: () => void;
}) {
  const library = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  // Phones and tablets also offer the camera, as mobile's picker does.
  const touch = useMediaQuery("(pointer: coarse)");
  const accept = "image/jpeg,image/png,image/webp";
  return (
    <>
      <div className="field">
        <span className="field-label" id="id-photo-label">
          DCPH ID photo
        </span>
        <div
          className="photo-picker"
          role="group"
          aria-labelledby="id-photo-label"
          aria-describedby={photoError ? "id-photo-error" : undefined}
        >
          {photo ? (
            <>
              <Image
                className="photo-thumb"
                src={photo.preview}
                alt="Your DCPH ID photo"
                width={64}
                height={48}
                unoptimized
              />
              <div className="photo-meta">
                <p className="type-body-strong">{photo.name}</p>
                <p className="muted type-small">{fileSize(photo.file.size)} · ready to upload</p>
              </div>
              <Button variant="text" small onClick={onRemove}>
                Remove
              </Button>
            </>
          ) : (
            <>
              <Icon name="parcel" size={20} />
              <p className="muted photo-meta" role="status">
                {preparing ? "Preparing photo…" : "JPEG, PNG or WebP, up to 20 MB."}
              </p>
              <Button
                id="choose-photo"
                variant="secondary"
                small
                disabled={preparing}
                onClick={() => library.current?.click()}
              >
                Choose photo
              </Button>
              {touch && (
                <Button
                  variant="secondary"
                  small
                  disabled={preparing}
                  onClick={() => camera.current?.click()}
                >
                  Take photo
                </Button>
              )}
            </>
          )}
          <input
            ref={library}
            id="id-photo"
            type="file"
            accept={accept}
            hidden
            aria-label="DCPH ID photo file"
            onChange={(event) => onChoose(event.target.files?.[0])}
          />
          <input
            ref={camera}
            id="id-camera"
            type="file"
            accept={accept}
            capture="environment"
            hidden
            aria-label="DCPH ID photo from the camera"
            onChange={(event) => onChoose(event.target.files?.[0])}
          />
        </div>
        {photoError && (
          <small id="id-photo-error" className="field-error">
            {photoError}
          </small>
        )}
      </div>
      <Field
        id="inviteCode"
        label="Or an invite code"
        autoComplete="off"
        maxLength={10}
        placeholder="Only if you don't have a DCPH ID photo"
        hint={
          <>
            Contact Renier Express on Facebook to receive an invite code:{" "}
            {supportContacts.map((contact, index) => (
              <span key={contact.href}>
                {index > 0 && " or "}
                <a
                  className="text-link"
                  href={contact.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {contact.name}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>
            ))}
            .
          </>
        }
        error={form.formState.errors.inviteCode?.message}
        {...form.register("inviteCode", {
          setValueAs: (value?: string) => value?.trim() || undefined,
        })}
      />
    </>
  );
}

export function ReviewStep({
  values,
  photo,
  agreed,
  agreeError,
  onAgree,
  onEdit,
}: {
  values: RegistrationValues;
  photo?: ChosenPhoto;
  agreed: boolean;
  agreeError: string;
  onAgree: (value: boolean) => void;
  onEdit: (step: number) => void;
}) {
  const code = values.inviteCode?.trim();
  const rows: [string, React.ReactNode, number][] = [
    [
      "Your details",
      <>
        {joinRegistrationName(values.firstName, values.lastName)}
        <br />
        {mobileNumber(values.contactNumber)}
        <br />
        {values.email}
      </>,
      1,
    ],
    [
      "Password",
      <>
        <span aria-hidden="true">••••••••••</span>
        <span className="sr-only">Set, not shown</span>
      </>,
      2,
    ],
    ["Membership", code ? `Invite code: ${code}` : `DCPH ID photo: ${photo?.name ?? ""}`, 3],
  ];
  return (
    <>
      <ul className="review-list">
        {rows.map(([label, value, step]) => (
          <li key={label} className="review-row">
            <div>
              <h2 className="muted type-small review-label">{label}</h2>
              <p>{value}</p>
            </div>
            <Button
              variant="text"
              small
              aria-label={`Edit ${label.toLowerCase()}`}
              onClick={() => onEdit(step)}
            >
              Edit
            </Button>
          </li>
        ))}
      </ul>
      <div className="field">
        <label className="check">
          <input
            id="agreement"
            type="checkbox"
            checked={agreed}
            aria-invalid={Boolean(agreeError) || undefined}
            aria-describedby={agreeError ? "agreement-error" : undefined}
            onChange={(event) => onAgree(event.target.checked)}
          />
          <span>
            I agree to the{" "}
            <Link className="text-link" href="/terms-of-service" target="_blank">
              Terms of Service
            </Link>{" "}
            and the{" "}
            <Link className="text-link" href="/privacy-policy" target="_blank">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {agreeError && (
          <small id="agreement-error" className="field-error">
            {agreeError}
          </small>
        )}
      </div>
    </>
  );
}
