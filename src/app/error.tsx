"use client";

import { PublicShell } from "@/components/layout/public-shell";

export default function ErrorPage() {
  return (
    <PublicShell>
      <section className="card starter-page" aria-labelledby="recovery-title">
        <h1 id="recovery-title">Unable to load this page</h1>
        <p className="muted">
          Please try again. If you submitted a booking or account change, check its status before
          submitting it again.
        </p>
        <div className="actions">
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Try again
          </button>
          {/* Reload the document so navigation also recovers a failed client router. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="button secondary" href="/member/orders">
            Go to orders
          </a>
        </div>
      </section>
    </PublicShell>
  );
}
