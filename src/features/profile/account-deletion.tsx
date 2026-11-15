"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { api, ClientError } from "@/lib/api/client";
import {
  deletionRequest,
  deletionRequestInput,
  type DeletionRequest,
} from "@/lib/api/account-lifecycle";
import { shortDate } from "@/lib/format";
import { useMember } from "@/features/auth/member-session";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/notice";
import { PasswordField, TextAreaField } from "@/components/ui/form-controls";

const REASON_MAX = 500;
const PATH = "/api/customer/me/deletion-request";

/**
 * GET /me/deletion-request answers `null` when the member never asked.
 * `api()` treats an empty body as unreadable, so this read keeps its
 * headers and errors but accepts null.
 */
async function readDeletionRequest(signal?: AbortSignal): Promise<DeletionRequest | null> {
  let response: Response;
  try {
    response = await fetch(PATH, {
      credentials: "same-origin",
      cache: "no-store",
      signal,
      headers: { "x-renier-request": "1" },
    });
  } catch {
    throw new ClientError("Check your connection and try again.", 0);
  }
  const result = await response.json().catch(() => undefined);
  if (!response.ok)
    throw new ClientError(
      result?.message ?? "The request could not be completed.",
      response.status,
      result?.code,
    );
  const parsed = deletionRequest.nullable().safeParse(result);
  if (!parsed.success)
    throw new ClientError(
      "The service returned an unreadable response. Please try again.",
      502,
      "CONTRACT",
    );
  return parsed.data;
}

/**
 * Delete account (account_deletion_screen.dart): the member asks an
 * administrator to delete the account, with the current password and an
 * optional reason, sees the latest request, and can cancel one that waits.
 */
export function AccountDeletion() {
  const member = useMember();
  const key = [member.id, "deletion-request"];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => readDeletionRequest(signal),
  });

  return (
    <div className="page page-form account-deletion">
      <Link href="/member/profile" className="back-link">
        <Icon name="chevron" size={20} />
        Profile
      </Link>
      <div className="page-head">
        <h1>Delete account</h1>
      </div>
      {query.isPending && (
        <span className="skeleton skeleton-card" role="status" aria-label="Loading your request" />
      )}
      {query.isError && (
        <div className="notice notice-danger" role="alert">
          <p>{query.error.message}</p>
          <div className="button-row">
            <Button variant="secondary" small onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        </div>
      )}
      {query.isSuccess &&
        (query.data?.status === "pending" ? (
          <PendingRequest request={query.data} />
        ) : (
          <RequestForm last={query.data} />
        ))}
    </div>
  );
}

/** A request waiting for review, and its Cancel request. */
function PendingRequest({ request }: { request: DeletionRequest }) {
  const member = useMember();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keep = useRef<HTMLButtonElement>(null);

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = deletionRequest.parse(await api(PATH, { method: "DELETE" }));
      setAsking(false);
      client.setQueryData([member.id, "deletion-request"], result);
    } catch (e) {
      setAsking(false);
      setError((e as Error).message);
      // Read again: the request may have been cancelled or decided meanwhile.
      void client.invalidateQueries({ queryKey: [member.id, "deletion-request"] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Notice tone="pending" title="Deletion requested">
        <p>
          Deletion requested on {shortDate(request.requestedAt)}. An administrator will review it
          within 30 days.
        </p>
      </Notice>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <Button variant="secondary" onClick={() => setAsking(true)}>
          Cancel request
        </Button>
      </div>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        busy={busy}
        role="alertdialog"
        title="Cancel your deletion request?"
        description="Your account will stay as it is."
        initialFocus={keep}
      >
        <DialogActions>
          <Button ref={keep} variant="quiet" disabled={busy} onClick={() => setAsking(false)}>
            Keep request
          </Button>
          <Button busy={busy} busyLabel="Cancelling…" onClick={() => void cancel()}>
            Cancel request
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

/** What the last finished request says, above the form. */
function LastRequest({ last }: { last: DeletionRequest | null }) {
  if (last?.status === "rejected")
    return (
      <Notice tone="warning" title="Your last request was not approved">
        <p>{last.decisionNote?.trim() || "The administrator gave no reason."}</p>
      </Notice>
    );
  if (last?.status === "cancelled")
    return (
      <p className="muted">
        You cancelled your last request
        {last.decidedAt ? ` on ${shortDate(last.decidedAt)}` : ""}.
      </p>
    );
  if (last?.status === "approved")
    return (
      <Notice tone="success" title="Your request was approved">
        <p>
          Your account is being deleted
          {last.decidedAt ? ` (approved on ${shortDate(last.decidedAt)})` : ""}.
        </p>
      </Notice>
    );
  return null;
}

type Errors = { reason?: string; currentPassword?: string };

function RequestForm({ last }: { last: DeletionRequest | null }) {
  const member = useMember();
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  useUnsavedChanges(reason.trim() !== "" || password !== "");

  function check(): Errors {
    const found: Errors = {};
    if (!password) found.currentPassword = "Current password is required.";
    const parsed = deletionRequestInput.safeParse({
      currentPassword: password || "x",
      reason,
    });
    if (!parsed.success)
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]) as keyof Errors;
        if (!found[field]) found[field] = issue.message;
      }
    return found;
  }

  function review(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setProblem("");
    const found = check();
    setErrors(found);
    if (found.reason) document.getElementById("deletion-reason")?.focus();
    else if (found.currentPassword) document.getElementById("deletion-password")?.focus();
    else setAsking(true);
  }

  async function send() {
    if (busy) return;
    setBusy(true);
    try {
      const body = deletionRequestInput.parse({
        currentPassword: password,
        ...(reason.trim() ? { reason } : {}),
      });
      const result = deletionRequest.parse(await api(PATH, { method: "POST", body }));
      setAsking(false);
      setPassword("");
      setReason("");
      client.setQueryData([member.id, "deletion-request"], result);
    } catch (e) {
      setAsking(false);
      setProblem((e as Error).message);
      // A lost response may still have created the request; read it again.
      const lost = !(e instanceof ClientError) || e.status === 0 || e.status >= 500;
      if (lost || (e instanceof ClientError && e.status === 409))
        void client.invalidateQueries({ queryKey: [member.id, "deletion-request"] });
      document.getElementById("deletion-password")?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <p>
        Ask an administrator to delete your account. Your name, contact details, saved addresses and
        sign-in will be removed. Booking records are kept as required by law. You can keep using
        your account until your request is handled.
      </p>
      <LastRequest last={last} />
      <form className="card form" noValidate onSubmit={review}>
        {problem && (
          <div className="notice notice-danger" role="alert">
            <p>{problem}</p>
          </div>
        )}
        <TextAreaField
          id="deletion-reason"
          label="Reason"
          optional
          rows={3}
          maxLength={REASON_MAX}
          value={reason}
          hint={`${reason.length}/${REASON_MAX}`}
          error={errors.reason}
          disabled={busy}
          onChange={(event) => {
            setReason(event.target.value);
            if (errors.reason) setErrors({ ...errors, reason: undefined });
          }}
        />
        <PasswordField
          id="deletion-password"
          label="Current password"
          markRequired
          autoComplete="current-password"
          value={password}
          error={errors.currentPassword}
          disabled={busy}
          onChange={(event) => {
            setPassword(event.target.value);
            if (errors.currentPassword) setErrors({ ...errors, currentPassword: undefined });
          }}
        />
        <div className="button-row form-actions">
          <Button type="submit" variant="danger" busy={busy} busyLabel="Sending…">
            Request deletion
          </Button>
        </div>
      </form>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        busy={busy}
        role="alertdialog"
        title="Request account deletion?"
        description="An administrator will review your request within 30 days."
        initialFocus={keep}
      >
        <DialogActions>
          <Button ref={keep} variant="quiet" disabled={busy} onClick={() => setAsking(false)}>
            Cancel
          </Button>
          <Button variant="danger" busy={busy} busyLabel="Sending…" onClick={() => void send()}>
            Send request
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
