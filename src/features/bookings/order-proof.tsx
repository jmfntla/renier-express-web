"use client";

import { useRef, useState } from "react";
import type { OrderProof } from "@/lib/api/order-evidence";
import { recordedTime } from "@/lib/api/order-evidence";
import { peso } from "@/lib/api/shipping";

function ProofImage({
  url,
  label,
  refresh,
}: {
  url: string;
  label: string;
  refresh: () => Promise<unknown>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  async function retry() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await refresh();
      setFailed(false);
      setAttempt((value) => value + 1);
    } catch {
      setError("The image link could not be refreshed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const recovery = (
    <div>
      <p>{label} could not be loaded. Its link may have expired.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="text-button" disabled={busy} onClick={retry}>
        {busy ? "Refreshing image..." : "Refresh image link"}
      </button>
    </div>
  );
  return (
    <div className="proof-media">
      {failed ? (
        recovery
      ) : (
        <button
          className="proof-thumbnail"
          type="button"
          onClick={() => dialog.current?.showModal()}
          aria-label={`Enlarge ${label.toLowerCase()}`}
        >
          {/* Signed private media bypasses image optimization and its shared cache. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={attempt}
            src={url}
            alt={label}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailed(true)}
          />
          <span>{label} · Enlarge</span>
        </button>
      )}
      <dialog ref={dialog} className="proof-viewer" aria-label={label}>
        <div className="page-heading">
          <h2>{label}</h2>
          <button
            className="button secondary"
            type="button"
            onClick={() => dialog.current?.close()}
          >
            Close image
          </button>
        </div>
        {failed ? (
          recovery
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={attempt}
              src={url}
              alt={label}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
            />
          </>
        )}
      </dialog>
    </div>
  );
}

export function OrderProofSection({
  proof,
  title,
  refresh,
}: {
  proof: OrderProof;
  title: string;
  refresh: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function refreshProof() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await refresh();
    } catch {
      setError("Proof could not be refreshed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const coordinates = proof.latitude != null && proof.longitude != null;
  return (
    <section className="card section-gap" aria-label={title}>
      <div className="page-heading">
        <h2>{title}</h2>
        <button type="button" className="text-button" disabled={busy} onClick={refreshProof}>
          Refresh proof
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <p className="muted">
        Recorded <time dateTime={proof.capturedAt}>{recordedTime(proof.capturedAt)}</time>{" "}
        (Philippine time)
      </p>
      <div className="proof-grid">
        {proof.photoUrl ? (
          <ProofImage
            key={proof.photoUrl}
            url={proof.photoUrl}
            label={`${title} photo`}
            refresh={refresh}
          />
        ) : (
          <p>Photo unavailable.</p>
        )}
        {proof.signatureUrl && (
          <ProofImage
            key={proof.signatureUrl}
            url={proof.signatureUrl}
            label="Recipient signature"
            refresh={refresh}
          />
        )}
      </div>
      {proof.remarks && <p className="rating-comment">{proof.remarks}</p>}
      {proof.amountCollected !== undefined && (
        <p>Amount collected: {peso(proof.amountCollected)}</p>
      )}
      {proof.paymentStatus && <p>Payment: {proof.paymentStatus.replaceAll("_", " ")}</p>}
      {proof.collectionShortfallReason && (
        <p>Collection shortfall: {proof.collectionShortfallReason}</p>
      )}
      {coordinates && (
        <a
          className="text-link"
          href={`https://www.google.com/maps/search/?api=1&query=${proof.latitude},${proof.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          View recorded location
        </a>
      )}
    </section>
  );
}
