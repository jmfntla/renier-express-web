"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useMember } from "./member-session";
import { api } from "@/lib/api/client";
import { safeReturnTo } from "@/lib/api/contracts";

/** Offers the guide again to a member who chose to see it later. */
const steps = [
  {
    title: "Prepare your delivery",
    text: "Have the pickup and recipient addresses, recipient mobile number and parcel description ready. Saved addresses can fill these details for your next booking.",
  },
  {
    title: "Review before booking",
    text: "Choose the schedule, check the delivery fee and enter an item amount only if it must be collected from the recipient. Confirm the total before submitting. If a response is interrupted, check Orders before trying again.",
  },
  {
    title: "Follow your order",
    text: "Open Orders for delivery updates and available actions. The notification bell opens updates over your current page. Your profile and notification preferences are in the account menu.",
  },
];
export function MemberOnboarding({ returnTo }: { returnTo: string }) {
  const member = useMember();
  const query = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [failedDestination, setFailedDestination] = useState<string>();
  useEffect(() => {
    heading.current?.focus();
  }, []);
  // Recorded on the account (POST /me/onboarding/complete), so the guide is not
  // shown again on this or any other device, including the mobile app.
  async function complete(destination: string) {
    if (busy) return;
    setBusy(true);
    setFailedDestination(undefined);
    try {
      if (member.onboardingCompletedAt == null) {
        await api("/api/customer/me/onboarding/complete", { method: "POST" });
        await query.invalidateQueries({ queryKey: [member.id, "session"] });
      }
      window.location.assign(destination);
    } catch {
      setFailedDestination(destination);
      setBusy(false);
    }
  }
  const destination = safeReturnTo(returnTo);
  const continueLater =
    failedDestination === "/member" ? "/member?onboarding=later" : (failedDestination ?? "/member");
  return (
    <div className="auth-page guide-page">
      <section className="card auth-card auth-form" aria-labelledby="delivery-guide-title">
        <h1 id="delivery-guide-title" ref={heading} tabIndex={-1}>
          How to book and track a delivery
        </h1>
        <ol className="numbered-steps guide-steps">
          {steps.map((step) => (
            <li key={step.title}>
              <div>
                <h2 className="type-body-strong">{step.title}</h2>
                <p className="muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        {failedDestination ? (
          // The original buttons give way to two exits: try again, or go on.
          <div className="notice notice-danger" role="alert">
            <p>We couldn&apos;t save that you&apos;ve seen this guide.</p>
            <div className="button-row">
              <Button
                small
                busy={busy}
                busyLabel="Saving…"
                onClick={() => complete(failedDestination)}
              >
                Try again
              </Button>
              <Link className="text-link" href={continueLater}>
                Continue without saving
              </Link>
            </div>
          </div>
        ) : (
          <div className="button-row">
            <Button
              busy={busy}
              busyLabel="Saving…"
              onClick={() => complete("/member/bookings/new")}
            >
              Book a delivery
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => complete(destination)}>
              {destination === "/member" ? "Go to Home" : "Continue to your page"}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
