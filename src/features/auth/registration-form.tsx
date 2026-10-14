"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema } from "@/lib/api/contracts";
import { api, announceSessionChange, ClientError } from "@/lib/api/client";
import { Field, FormMessage, PasswordField } from "@/components/ui/form-controls";

async function jpegImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPEG, PNG or WebP photo.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Cannot open this image. Choose a JPEG or PNG photo.");
  }
  try {
    const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    if (!blob || blob.size > 5 * 1024 * 1024)
      throw new Error("Choose a smaller image. The upload limit is 5 MB.");
    return new File([blob], "dcph-id.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

export function RegistrationForm({ initialCode }: { initialCode: string }) {
  const [method, setMethod] = useState<"photo" | "invite">(initialCode ? "invite" : "photo");
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState("");
  const [processing, setProcessing] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const submissionLock = useRef(false);
  const processingRef = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const photoVersion = useRef(0);
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      contactNumber: "",
      password: "",
      inviteCode: initialCode || undefined,
      dcphIdPhotoPath: undefined as string | undefined,
    },
  });
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(
    () => () => {
      photoVersion.current++;
    },
    [],
  );
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function clearPhoto() {
    photoVersion.current++;
    processingRef.current = false;
    uploaded.current = null;
    setPhoto(undefined);
    setPreview("");
    setProcessing(false);
    if (photoInput.current) photoInput.current.value = "";
    if (cameraInput.current) cameraInput.current.value = "";
  }
  function changeMethod(next: "photo" | "invite") {
    clearPhoto();
    setError("");
    setMethod(next);
  }
  async function choosePhoto(file?: File) {
    const version = ++photoVersion.current;
    uploaded.current = null;
    setPhoto(undefined);
    setPreview("");
    setError("");
    if (!file) {
      processingRef.current = false;
      setProcessing(false);
      return;
    }
    processingRef.current = true;
    setProcessing(true);
    try {
      const image = await jpegImage(file);
      if (version === photoVersion.current) {
        setPhoto(image);
        setPreview(URL.createObjectURL(image));
      }
    } catch (e) {
      if (version === photoVersion.current) setError((e as Error).message);
    } finally {
      if (version === photoVersion.current) {
        processingRef.current = false;
        setProcessing(false);
      }
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submissionLock.current || processingRef.current) return;
    setError("");
    if (form.getValues("password") !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (!agreed) {
      setError("You need to accept the Terms of Service and Privacy Policy to continue.");
      return;
    }
    if (method === "photo" && !photo) {
      setError("Choose your DCPH ID photo.");
      return;
    }
    // Acquire before async validation so simultaneous submit events cannot overlap.
    submissionLock.current = true;
    setBusy(true);
    let registrationSent = false;
    let keepLocked = false;
    try {
      // Local validation marker is always replaced by the upload response before sending.
      form.setValue("dcphIdPhotoPath", method === "photo" ? "pending-upload" : undefined);
      form.setValue("inviteCode", method === "invite" ? form.getValues("inviteCode") : undefined);
      if (!(await form.trigger())) {
        // Validation ran under the write lock; focus only after controls are enabled again.
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>('form [aria-invalid="true"]')?.focus(),
        );
        return;
      }
      const input = registerSchema.parse(form.getValues());
      if (method === "invite") {
        const result = await api<{ valid: boolean; message: string }>(
          `/api/auth/invite?code=${encodeURIComponent(input.inviteCode!)}`,
        );
        if (!result.valid) throw new Error(result.message);
      } else if (photo) {
        if (uploaded.current?.file !== photo) {
          const data = new FormData();
          data.set("file", photo);
          const result = await api<{ objectPath: string }>("/api/auth/registration-photo", {
            method: "POST",
            form: data,
          });
          uploaded.current = { file: photo, path: result.objectPath };
        }
        input.dcphIdPhotoPath = uploaded.current!.path;
      }
      registrationSent = true;
      const result = await api<{ destination: string }>("/api/auth/register", {
        method: "POST",
        body: input,
      });
      if (
        !["/member", "/account-status/rejected", "/account-status/suspended"].includes(
          result.destination,
        )
      )
        throw new ClientError("The account response could not be confirmed.", 502, "CONTRACT");
      keepLocked = true;
      announceSessionChange();
      window.location.assign(result.destination);
    } catch (e) {
      if (registrationSent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500)) {
        keepLocked = true;
        setUncertain(true);
        form.setValue("password", "");
        setConfirm("");
        clearPhoto();
        setError("Your account may have been created. Sign in to check before registering again.");
      } else {
        setError((e as Error).message);
      }
    } finally {
      if (!keepLocked) submissionLock.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="form-stack" noValidate onSubmit={submit}>
      {error && (
        <div ref={errorRef} tabIndex={-1}>
          <FormMessage>
            {error}
            {uncertain && (
              <p>
                <Link className="text-link" href="/login">
                  Sign in to check your account
                </Link>
              </p>
            )}
          </FormMessage>
        </div>
      )}
      <fieldset disabled={busy || uncertain} className="form-stack plain-fieldset">
        <div className="form-grid">
          <Field
            id="fullName"
            label="Full name"
            autoComplete="name"
            error={form.formState.errors.fullName?.message}
            {...form.register("fullName")}
          />
          <Field
            id="contactNumber"
            label="Mobile number"
            autoComplete="tel"
            type="tel"
            placeholder="09XXXXXXXXX"
            error={form.formState.errors.contactNumber?.message}
            {...form.register("contactNumber")}
          />
        </div>
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          error={form.formState.errors.email?.message}
          {...form.register("email")}
        />
        <div className="form-grid">
          <PasswordField
            id="password"
            autoComplete="new-password"
            error={form.formState.errors.password?.message}
            {...form.register("password")}
          />
          <PasswordField
            id="confirm-password"
            label="Confirm password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <small className="muted">
          At least 8 characters, with uppercase, lowercase, a number and a symbol.
        </small>
        <fieldset className="verification">
          <legend>Membership verification</legend>
          <div className="choice-row">
            <label>
              <input
                type="radio"
                name="verification"
                checked={method === "photo"}
                onChange={() => changeMethod("photo")}
              />
              DCPH ID photo
            </label>
            <label>
              <input
                type="radio"
                name="verification"
                checked={method === "invite"}
                onChange={() => changeMethod("invite")}
              />
              Invite code
            </label>
          </div>
          {method === "invite" ? (
            <Field
              id="inviteCode"
              label="Invite code"
              autoComplete="off"
              maxLength={10}
              error={form.formState.errors.inviteCode?.message}
              {...form.register("inviteCode")}
            />
          ) : (
            <div className="upload-box">
              <label htmlFor="id-photo">Choose your DCPH ID photo</label>
              <input
                id="id-photo"
                ref={photoInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void choosePhoto(e.target.files?.[0])}
              />
              <label className="text-link camera-label" htmlFor="id-camera">
                Take a photo
              </label>
              <input
                id="id-camera"
                ref={cameraInput}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={(e) => void choosePhoto(e.target.files?.[0])}
              />
              {processing && <p role="status">Preparing image...</p>}
              {preview && (
                <Image
                  className="id-preview"
                  src={preview}
                  alt="Selected DCPH ID"
                  width={240}
                  height={180}
                  unoptimized
                />
              )}
              {(photo || processing) && (
                <button type="button" className="text-button" onClick={clearPhoto}>
                  Remove photo
                </button>
              )}
              <small className="muted">
                Your ID will be reviewed before you can book deliveries.
              </small>
            </div>
          )}
        </fieldset>
        <label className="check-label">
          <input
            id="agreement"
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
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
        <button
          type="submit"
          className="button full-width"
          disabled={busy || processing || uncertain}
        >
          {busy ? "Creating account..." : "Create account"}
        </button>
      </fieldset>
      <p className="form-footer">
        Already registered?{" "}
        <Link className="text-link" href="/login">
          Sign in
        </Link>
      </p>
    </form>
  );
}
