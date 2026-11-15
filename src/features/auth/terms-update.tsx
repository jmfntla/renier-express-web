"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { api, ClientError } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { termsDocument } from "@/components/content/support-content";
import { CURRENT_TERMS_VERSION, TERMS_VERSION_LABEL } from "@/lib/content/legal";
import { termsSections } from "@/lib/content/support-pages";
import { DirectSignOut } from "./logout-button";

type Problem = { message: string; outdated: boolean };

/**
 * Updated terms (renier-express terms_update_screen.dart). The member reads
 * the Terms of Service shown here, and the Privacy Policy, and accepts the
 * version this website carries. A 409 means the backend has moved on since
 * this page was loaded: the account's current version is read again, and if
 * this website does not carry it yet the member is told to reload, as the app
 * asks for an update.
 */
export function TermsUpdate({
  currentVersion,
  returnTo,
}: {
  currentVersion: string | null;
  returnTo: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // Reading the account's terms again after a 409; accepting waits for it.
  const [reloading, startReload] = useTransition();
  const [problem, setProblem] = useState<Problem | null>(null);
  const alert = useRef<HTMLDivElement>(null);
  const needsNewerPage = currentVersion !== null && currentVersion !== CURRENT_TERMS_VERSION;

  useEffect(() => {
    if (problem) alert.current?.focus();
  }, [problem]);

  async function accept() {
    if (busy || reloading) return;
    setBusy(true);
    setProblem(null);
    try {
      await api("/api/customer/me/accept-terms", {
        method: "POST",
        body: { version: CURRENT_TERMS_VERSION },
      });
      // A full load, so the member navigation comes back with the page.
      window.location.assign(returnTo);
      return;
    } catch (error) {
      const outdated = error instanceof ClientError && error.status === 409;
      setProblem({ message: (error as Error).message, outdated });
      // terms_version_outdated: read the account's current terms again.
      if (outdated) startReload(() => router.refresh());
    }
    setBusy(false);
  }

  const problemNotice = problem && (
    <div ref={alert} tabIndex={-1}>
      <Notice tone={problem.outdated ? "warning" : "danger"}>
        <p>{problem.message}</p>
      </Notice>
    </div>
  );

  if (needsNewerPage)
    return (
      <section className="page page-narrow terms-update" aria-labelledby="terms-update-title">
        <h1 id="terms-update-title">Updated terms</h1>
        {problemNotice}
        <p>A newer version of this page is needed to review the updated terms.</p>
        <div className="button-row stack-on-phone">
          <Button onClick={() => window.location.reload()}>Reload page</Button>
          <DirectSignOut variant="secondary" destination="/login" />
        </div>
      </section>
    );

  return (
    <section className="page page-narrow terms-update" aria-labelledby="terms-update-title">
      <div className="terms-update-head">
        <h1 id="terms-update-title">Updated terms</h1>
        <p>
          We have updated our Terms of Service and Privacy Policy. Please read them and accept to
          keep using Renier Express.
        </p>
        <p>
          <Link className="text-link" href="/privacy-policy">
            Privacy Policy
          </Link>
        </p>
      </div>
      <article className="card terms-update-document" aria-labelledby="terms-update-document">
        <div className="terms-update-document-head">
          <h2 id="terms-update-document">Terms of Service</h2>
          <p className="muted type-small">{TERMS_VERSION_LABEL}</p>
        </div>
        {termsDocument(termsSections).map((section) => (
          <section key={section.heading} className="terms-update-section">
            <h3>{section.heading}</h3>
            {section.body}
          </section>
        ))}
      </article>
      {problemNotice}
      <div className="button-row stack-on-phone">
        <Button
          busy={busy || reloading}
          busyLabel={reloading ? "Loading the terms…" : "Accepting…"}
          onClick={() => void accept()}
        >
          I accept
        </Button>
        <DirectSignOut variant="secondary" destination="/login" />
      </div>
    </section>
  );
}
