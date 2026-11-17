"use client";
import { useState, type ComponentProps, type ReactNode } from "react";

// Fields (the app's input theme): label above, 12px corners, a brand-red
// border when focused, field border at 3.46:1.
// Required labels end in a red "*" (the form says "Fields marked * are
// required." once), optional ones say "(optional)". The hint and the error
// sit under the field and are both part of its description.

type FieldFrame = {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Shows the required mark. The form validates; the browser does not. */
  markRequired?: boolean;
  optional?: boolean;
  /** Content on the label row's right, such as "Forgot password?". */
  labelAction?: ReactNode;
};

export function describedBy(id: string, hint?: ReactNode, error?: string) {
  const ids = [hint ? `${id}-hint` : undefined, error ? `${id}-error` : undefined].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

export function FieldLabel({
  htmlFor,
  label,
  markRequired,
  optional,
}: {
  htmlFor: string;
  label: ReactNode;
  markRequired?: boolean;
  optional?: boolean;
}) {
  return (
    <label htmlFor={htmlFor}>
      {label}
      {markRequired && (
        <span className="required-mark" aria-hidden="true">
          *
        </span>
      )}
      {optional && " "}
      {optional && <span className="optional-mark">(optional)</span>}
    </label>
  );
}

function FieldShell({
  id,
  label,
  hint,
  error,
  markRequired,
  optional,
  labelAction,
  children,
}: FieldFrame & { children: ReactNode }) {
  const labelNode = (
    <FieldLabel htmlFor={id} label={label} markRequired={markRequired} optional={optional} />
  );
  return (
    <div className="field">
      {labelAction ? (
        <div className="field-label-row">
          {labelNode}
          {labelAction}
        </div>
      ) : (
        labelNode
      )}
      {children}
      {hint && (
        <small id={`${id}-hint`} className="field-hint">
          {hint}
        </small>
      )}
      {error && (
        <small className="field-error" id={`${id}-error`}>
          {error}
        </small>
      )}
    </div>
  );
}

export function Field({
  label,
  error,
  hint,
  id,
  markRequired,
  optional,
  labelAction,
  ...props
}: Omit<ComponentProps<"input">, "id"> & FieldFrame) {
  return (
    <FieldShell {...{ id, label, hint, error, markRequired, optional, labelAction }}>
      <input
        {...props}
        id={id}
        aria-required={markRequired || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
      />
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  error,
  hint,
  id,
  markRequired,
  optional,
  ...props
}: Omit<ComponentProps<"textarea">, "id"> & FieldFrame) {
  return (
    <FieldShell {...{ id, label, hint, error, markRequired, optional }}>
      <textarea
        {...props}
        id={id}
        aria-required={markRequired || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
      />
    </FieldShell>
  );
}

export function SelectField({
  label,
  error,
  hint,
  id,
  markRequired,
  optional,
  children,
  ...props
}: Omit<ComponentProps<"select">, "id"> & FieldFrame) {
  return (
    <FieldShell {...{ id, label, hint, error, markRequired, optional }}>
      <select
        {...props}
        id={id}
        aria-required={markRequired || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/**
 * A password with its own Show/Hide toggle. The toggle's text and accessible
 * name switch together ("Show password" / "Hide password").
 */
export function PasswordField({
  label = "Password",
  id,
  error,
  hint,
  markRequired,
  labelAction,
  toggleName,
  ...props
}: Omit<ComponentProps<"input">, "id"> &
  Omit<FieldFrame, "label"> & {
    label?: string;
    /** What the toggle names, when the label is not right ("confirmation"). */
    toggleName?: string;
  }) {
  const [visible, setVisible] = useState(false);
  const subject = toggleName ?? label.toLowerCase();
  return (
    <FieldShell {...{ id, label, hint, error, markRequired, labelAction }}>
      <div className="input-with-action">
        <input
          {...props}
          id={id}
          type={visible ? "text" : "password"}
          aria-required={markRequired || undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, hint, error)}
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${subject}`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </FieldShell>
  );
}

export function RequiredKey() {
  return <p className="required-key">Fields marked * are required.</p>;
}

export function FormMessage({
  children,
  success = false,
}: {
  children: ReactNode;
  success?: boolean;
}) {
  return (
    <div
      className={`notice ${success ? "notice-success" : "notice-danger"}`}
      role={success ? "status" : "alert"}
    >
      {children}
    </div>
  );
}

/** Live checklist of the strong-password rules (input-rules.ts strongPassword). */
export function PasswordRules({
  id,
  rules,
}: {
  id: string;
  rules: readonly { label: string; met: boolean }[];
}) {
  return (
    <ul className="rule-list" id={id} aria-label="Password rules">
      {rules.map((rule) => (
        <li key={rule.label} data-met={rule.met}>
          {rule.label}
          <span className="sr-only">{rule.met ? ", done" : ", not yet"}</span>
        </li>
      ))}
    </ul>
  );
}
