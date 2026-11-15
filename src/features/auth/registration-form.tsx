"use client";
import Link from "next/link";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { joinRegistrationName } from "@/lib/api/input-rules";
import { registrationFormSchema } from "./registration-values";
import { registerSchema } from "@/lib/api/contracts";
import { CURRENT_TERMS_VERSION } from "@/lib/content/legal";
import { api, announceSessionChange, ClientError } from "@/lib/api/client";
import { Button, ButtonLink } from "@/components/ui/button";
import { RequiredKey } from "@/components/ui/form-controls";
import { jpegImage } from "./id-photo";
import {
  DetailsStep,
  MembershipStep,
  PasswordStep,
  ReviewStep,
  StepProgress,
  type ChosenPhoto,
  type RegistrationValues,
} from "./registration-steps";

const TITLES = [
  "Create your account",
  "Choose a password",
  "Verify your membership",
  "Check your details",
];
const DESTINATIONS = ["/member", "/account-status/rejected", "/account-status/suspended"];

/**
 * Registration in four steps (owner decision 2026-10-19, Figma 21 to 24):
 * details, password, membership, review. Back keeps every entry. As on
 * mobile, either a DCPH ID photo or an invite code is enough; with both, the
 * code is used. The photo uploads only when the member creates the account.
 */
export function RegistrationForm({ initialCode }: { initialCode: string }) {
  const [step, setStep] = useState(1);
  const [confirmation, setConfirmation] = useState("");
  const [mismatch, setMismatch] = useState("");
  const [photo, setPhoto] = useState<ChosenPhoto>();
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [agreeError, setAgreeError] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const version = useRef(0);
  const form = useForm<RegistrationValues>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      contactNumber: "",
      password: "",
      inviteCode: initialCode.trim() || undefined,
    },
  });
  const disableGuard = useUnsavedChanges(
    !requestSent && (form.formState.isDirty || Boolean(confirmation || photo || agreed)),
    { title: "Leave registration?" },
  );
  const password = useWatch({ control: form.control, name: "password" });

  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus();
  }, [step, uncertain]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.preview);
    },
    [photo],
  );

  function go(next: number) {
    moved.current = true;
    setError("");
    setStep(next);
  }

  async function choosePhoto(file?: File) {
    const current = ++version.current;
    setPhotoError("");
    if (!file) return;
    setPreparing(true);
    try {
      const image = await jpegImage(file);
      if (current !== version.current) return;
      uploaded.current = null;
      setPhoto({ file: image, name: file.name, preview: URL.createObjectURL(image) });
    } catch (e) {
      if (current === version.current) setPhotoError((e as Error).message);
    } finally {
      if (current === version.current) setPreparing(false);
    }
  }

  function removePhoto() {
    version.current++;
    uploaded.current = null;
    setPhoto(undefined);
    setPhotoError("");
  }

  /** Checks the current step; true when the member can move on. */
  async function stepIsValid() {
    if (step === 1)
      return form.trigger(["firstName", "lastName", "contactNumber", "email"], {
        shouldFocus: true,
      });
    if (step === 2) {
      if (!(await form.trigger("password", { shouldFocus: true }))) return false;
      if (password === confirmation) return true;
      setMismatch("Passwords do not match.");
      document.getElementById("confirm-password")?.focus();
      return false;
    }
    if (step === 3) {
      const code = form.getValues("inviteCode")?.trim();
      if (!code && !photo) {
        setPhotoError("Upload your DCPH ID photo or enter a valid invite code to continue.");
        document.getElementById("choose-photo")?.focus();
        return false;
      }
      if (!code) return true;
      if (!(await form.trigger("inviteCode", { shouldFocus: true }))) return false;
      setChecking(true);
      try {
        const result = await api<{ valid: boolean; message: string }>(
          `/api/auth/invite?code=${encodeURIComponent(code)}`,
        );
        if (result.valid) return true;
        form.setError("inviteCode", { message: result.message }, { shouldFocus: true });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setChecking(false);
      }
      return false;
    }
    return true;
  }

  async function next(event: React.FormEvent) {
    event.preventDefault();
    if (step < 4) {
      if (await stepIsValid()) go(step + 1);
      return;
    }
    await submit();
  }

  async function submit() {
    if (lock.current) return;
    if (!agreed) {
      setAgreeError("Accept the Terms of Service and Privacy Policy to continue.");
      document.getElementById("agreement")?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    let keepLocked = false;
    try {
      const values = form.getValues();
      const code = values.inviteCode?.trim();
      let dcphIdPhotoPath: string | undefined;
      if (!code && photo) {
        if (uploaded.current?.file !== photo.file) {
          const data = new FormData();
          data.set("file", photo.file);
          const result = await api<{ objectPath: string }>("/api/auth/registration-photo", {
            method: "POST",
            form: data,
          });
          uploaded.current = { file: photo.file, path: result.objectPath };
        }
        dcphIdPhotoPath = uploaded.current!.path;
      }
      const body = registerSchema.parse({
        fullName: joinRegistrationName(values.firstName, values.lastName),
        email: values.email,
        contactNumber: values.contactNumber,
        password: values.password,
        // The version of the terms linked from the review step, as the app sends it.
        acceptedTermsVersion: CURRENT_TERMS_VERSION,
        ...(code ? { inviteCode: code } : { dcphIdPhotoPath }),
      });
      sent = true;
      setRequestSent(true);
      const result = await api<{ destination: string }>("/api/auth/register", {
        method: "POST",
        body,
      });
      if (!DESTINATIONS.includes(result.destination))
        throw new ClientError("The account response could not be confirmed.", 502, "CONTRACT");
      keepLocked = true;
      announceSessionChange();
      disableGuard(() => window.location.assign(result.destination));
    } catch (e) {
      if (sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500)) {
        // Never register twice: the account may exist already.
        keepLocked = true;
        form.setValue("password", "");
        setConfirmation("");
        moved.current = true;
        setUncertain(true);
      } else setError((e as Error).message);
    } finally {
      if (!keepLocked) {
        lock.current = false;
        setRequestSent(false);
      }
      setBusy(false);
    }
  }

  if (uncertain)
    return (
      <div className="form auth-form">
        <div className="auth-head">
          <h1 ref={heading} tabIndex={-1}>
            We couldn&apos;t confirm your registration
          </h1>
          <p className="muted">
            Your account may have been created. Sign in to check before you register again.
          </p>
        </div>
        <ButtonLink href="/login" block>
          Sign in
        </ButtonLink>
      </div>
    );

  return (
    <form noValidate className="form auth-form" onSubmit={next}>
      <StepProgress step={step} />
      <div className="auth-head">
        <h1 ref={heading} tabIndex={-1}>
          {TITLES[step - 1]}
        </h1>
        {step === 1 && initialCode && <p className="muted">Your invite code is filled in.</p>}
        {step === 1 && <RequiredKey />}
        {step === 3 && (
          <p className="muted">
            Add one of these: a photo of your DCPH (Dachshund Club of the Philippines) ID, or an
            invite code if you don&apos;t have an ID.
          </p>
        )}
      </div>
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}
      <fieldset className="plain form-section" disabled={busy}>
        <legend className="sr-only">{TITLES[step - 1]}</legend>
        {step === 1 && <DetailsStep form={form} />}
        {step === 2 && (
          <PasswordStep
            form={form}
            password={password}
            confirmation={confirmation}
            mismatch={mismatch}
            onConfirmation={(value) => {
              setConfirmation(value);
              setMismatch("");
            }}
          />
        )}
        {step === 3 && (
          <MembershipStep
            form={form}
            photo={photo}
            preparing={preparing}
            photoError={photoError}
            onChoose={(file) => void choosePhoto(file)}
            onRemove={removePhoto}
          />
        )}
        {step === 4 && (
          <ReviewStep
            values={form.getValues()}
            photo={photo}
            agreed={agreed}
            agreeError={agreeError}
            onAgree={(value) => {
              setAgreed(value);
              setAgreeError("");
            }}
            onEdit={go}
          />
        )}
      </fieldset>
      <div className={step === 1 ? "button-row" : "button-row step-actions"}>
        {step > 1 && (
          <Button variant="secondary" disabled={busy} onClick={() => go(step - 1)}>
            Back
          </Button>
        )}
        <Button
          type="submit"
          block={step === 1}
          busy={busy || checking}
          busyLabel={busy ? "Creating account…" : "Checking…"}
          disabled={preparing}
        >
          {step < 4 ? "Continue" : "Create account"}
        </Button>
      </div>
      {step === 1 && (
        <p className="auth-foot">
          <span className="muted">Already have an account?</span>{" "}
          <Link className="text-link" href="/login">
            Sign in
          </Link>
        </p>
      )}
    </form>
  );
}
