"use client";
import { useRef, useState } from "react";
import type { OrderProof } from "@/lib/api/order-evidence";
import { Icon } from "@/components/ui/icon";
import { money, timestamp } from "@/lib/format";
import { paymentStatusLabel } from "@/lib/api/order-status";

/**
 * A proof photo. Signed links expire, so a failed image asks the page to read
 * the order again once, silently; a second failure says so. No refresh controls.
 */
function ProofPhoto({
  url,
  label,
  reread,
  firstRetry,
}: {
  url: string;
  label: string;
  reread: () => Promise<unknown>;
  /** True the first time a photo in the section asks; the order is read again once. */
  firstRetry: () => boolean;
}) {
  const viewer = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<"ok" | "failed">("ok");
  async function failed() {
    if (!firstRetry()) {
      setState("failed");
      return;
    }
    try {
      // A new signed link remounts this photo (it is keyed by URL). If the
      // link did not change, the image is still broken.
      await reread();
      requestAnimationFrame(() => {
        if (image.current && image.current.naturalWidth === 0) setState("failed");
      });
    } catch {
      setState("failed");
    }
  }
  if (state === "failed")
    return <p className="muted proof-missing">Photo unavailable right now.</p>;
  return (
    <>
      <button
        ref={opener}
        type="button"
        className="proof-thumb"
        aria-label={`Enlarge ${label.toLowerCase()}`}
        onClick={() => viewer.current?.showModal()}
      >
        {/* Signed private media bypasses image optimization and its shared cache. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={image} src={url} alt={label} referrerPolicy="no-referrer" onError={failed} />
        <span className="proof-zoom" aria-hidden="true">
          <Icon name="search" size={16} />
        </span>
      </button>
      <dialog
        ref={viewer}
        className="photo-viewer"
        aria-label={label}
        onClose={() => opener.current?.focus()}
      >
        <button
          type="button"
          className="icon-button photo-viewer-close"
          aria-label="Close photo"
          onClick={() => viewer.current?.close()}
        >
          <Icon name="close" />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={label} referrerPolicy="no-referrer" />
      </dialog>
    </>
  );
}

export function ProofSection({
  proof,
  kind,
  reread,
}: {
  proof: OrderProof;
  kind: "delivery" | "pickup";
  reread: () => Promise<unknown>;
}) {
  const title = kind === "delivery" ? "Delivery proof" : "Pickup proof";
  const retried = useRef(false);
  const firstRetry = () => {
    if (retried.current) return false;
    retried.current = true;
    return true;
  };
  const spot =
    kind === "delivery" && proof.latitude != null && proof.longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${proof.latitude},${proof.longitude}`
      : undefined;
  return (
    <section className="proof" aria-labelledby={`${kind}-proof`}>
      <h3 id={`${kind}-proof`}>{title}</h3>
      <div className="proof-photos">
        {proof.photoUrl ? (
          <ProofPhoto
            key={proof.photoUrl}
            url={proof.photoUrl}
            label={`${title} photo`}
            reread={reread}
            firstRetry={firstRetry}
          />
        ) : (
          <p className="muted">No photo was recorded.</p>
        )}
        {proof.signatureUrl && (
          <ProofPhoto
            key={proof.signatureUrl}
            url={proof.signatureUrl}
            label="Recipient signature"
            reread={reread}
            firstRetry={firstRetry}
          />
        )}
      </div>
      <dl className="facts">
        <div>
          <dt>Captured</dt>
          <dd>
            <time dateTime={proof.capturedAt}>{timestamp(proof.capturedAt)}</time>
          </dd>
        </div>
        {proof.amountCollected !== undefined && (
          <div>
            <dt>Amount collected</dt>
            <dd>{money(proof.amountCollected)}</dd>
          </div>
        )}
        {proof.paymentStatus && (
          <div>
            <dt>Payment</dt>
            <dd>{paymentStatusLabel(proof.paymentStatus)}</dd>
          </div>
        )}
        {proof.collectionShortfallReason && (
          <div>
            <dt>Not collected</dt>
            <dd>{proof.collectionShortfallReason}</dd>
          </div>
        )}
        {proof.remarks && (
          <div>
            <dt>Rider note</dt>
            <dd className="preserve-lines">{proof.remarks}</dd>
          </div>
        )}
      </dl>
      {spot && (
        <a className="text-link" href={spot} target="_blank" rel="noopener noreferrer">
          View delivery spot on map
        </a>
      )}
    </section>
  );
}
