"use client";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { profileInputSchema } from "@/lib/api/contracts";
import { useMember } from "@/features/auth/member-session";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form-controls";
import { Notice } from "@/components/ui/notice";
import { AvatarControl } from "./avatar-control";
import { useAccountWrite } from "./account-write";

/**
 * Your details: the photo, name, email and number with the account status the
 * app shows, then full name and mobile number to edit (PATCH /me/profile).
 */
export function DetailsCard() {
  const member = useMember();
  const write = useAccountWrite();
  const [saved, setSaved] = useState("");
  const form = useForm({
    resolver: zodResolver(profileInputSchema),
    defaultValues: { fullName: member.fullName, contactNumber: member.contactNumber },
  });
  useUnsavedChanges(form.formState.isDirty);
  const locked = write.busy || write.uncertain;
  return (
    <section className="card profile-card" id="details" aria-labelledby="details-title">
      <h2 id="details-title" className="type-heading-2">
        Your details
      </h2>
      <AvatarControl />
      {member.registrationStatus === "approved" ? (
        <Notice tone="success" title="Verified DCPH member" headingLevel={3} live={false}>
          <p>Your account is active.</p>
        </Notice>
      ) : member.registrationStatus === "rejected" ? (
        <Notice tone="danger" title="Registration not approved" headingLevel={3} live={false}>
          <p>{member.rejectionReason?.trim() || "Your DCPH membership could not be verified."}</p>
        </Notice>
      ) : (
        <Notice tone="warning" title="Account pending verification" headingLevel={3} live={false}>
          <p>Booking access unlocks after admin approval.</p>
        </Notice>
      )}
      <form
        noValidate
        className="form"
        onSubmit={(event) => {
          setSaved("");
          void form.handleSubmit(async (values) => {
            const result = await write.run("profile", "PATCH", values, {
              matches: (profile) =>
                profile.fullName === values.fullName.trim() &&
                profile.contactNumber === values.contactNumber,
            });
            if (result) {
              form.reset(values);
              setSaved("Your details were saved.");
            }
          })(event);
        }}
      >
        <div className="field-row">
          <Field
            id="fullName"
            label="Full name"
            autoComplete="name"
            disabled={locked}
            error={form.formState.errors.fullName?.message}
            {...form.register("fullName", { onChange: () => setSaved("") })}
          />
          <Field
            id="contactNumber"
            label="Mobile number"
            type="tel"
            autoComplete="tel"
            disabled={locked}
            error={form.formState.errors.contactNumber?.message}
            {...form.register("contactNumber", { onChange: () => setSaved("") })}
          />
        </div>
        {write.error && (
          <p className="field-error" role="alert">
            {write.error}
          </p>
        )}
        {write.uncertain && (
          <div className="notice notice-warning" role="alert">
            <p>We couldn&apos;t confirm whether your details were saved.</p>
            <Button
              variant="secondary"
              small
              busy={write.busy}
              busyLabel="Checking…"
              onClick={async () => {
                if (await write.check()) {
                  form.reset(form.getValues());
                  setSaved("Your details were saved.");
                }
              }}
            >
              Check if it was saved
            </Button>
          </div>
        )}
        <div className="button-row form-actions">
          <p className="status-line" role="status">
            {saved}
          </p>
          <Button
            type="submit"
            busy={write.busy && !write.uncertain}
            busyLabel="Saving…"
            disabled={write.uncertain}
          >
            Save changes
          </Button>
        </div>
      </form>
    </section>
  );
}
