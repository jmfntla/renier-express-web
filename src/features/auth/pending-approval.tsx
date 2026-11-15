"use client";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { EmailReminder } from "@/features/profile/email-reminder";
import { AuthPin } from "./auth-pin";
import { useMember, useSessionProblem } from "./member-session";

/**
 * Pending approval (Figma 25, account-and-addresses.md §4). The session is
 * read every 15 seconds while this page is open (member-session.tsx), so an
 * approval or rejection moves the member on without a button. The timeline
 * is Help's ("typically takes 1 to 2 business days").
 */
export function PendingApproval() {
  const member = useMember();
  const client = useQueryClient();
  const problem = useSessionProblem();
  return (
    <div className="auth-page">
      <section className="card auth-card pending" aria-labelledby="pending-title">
        <div className="auth-head">
          <AuthPin />
          <h1 id="pending-title">We&apos;re checking your membership</h1>
          <p className="muted">
            This usually takes 1 to 2 business days. We&apos;ll notify you here when your account is
            approved. You can update your details on the{" "}
            <Link className="text-link" href="/member/profile">
              Profile page
            </Link>{" "}
            while you wait.
          </p>
        </div>
        <span className="status-chip" data-role="pending">
          Pending approval
        </span>
        {problem && (
          <div className="notice notice-warning" role="status">
            <p>We couldn&apos;t check your status. We&apos;ll keep trying.</p>
            <Button
              variant="secondary"
              small
              onClick={() => client.invalidateQueries({ queryKey: [member.id, "session"] })}
            >
              Check now
            </Button>
          </div>
        )}
        <EmailReminder />
        <div className="stack">
          <h2 className="type-heading-2">What happens next</h2>
          <ol className="numbered-steps">
            <li>Our team checks your registration details and DCPH ID photo.</li>
            <li>You get a notification here when you are approved.</li>
            <li>Then you can book your first delivery.</li>
          </ol>
        </div>
        <p>
          <span className="muted">Questions?</span>{" "}
          <Link className="text-link" href="/help-faqs#why-is-my-account-pending">
            Visit Help
          </Link>
        </p>
      </section>
    </div>
  );
}
