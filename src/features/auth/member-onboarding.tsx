"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useMember } from "./member-session";
import { api } from "@/lib/api/client";
import { safeReturnTo } from "@/lib/api/contracts";

// Content from mobile member_onboarding_screen.dart pages 2 and 3, as adapted in
// docs/ui-structure/account-and-addresses.md §5.
const bookingSteps = [
  {
    title: "Addresses",
    text: "Enter the pickup address and the recipient's name, mobile number and address. Your name and number come from your profile.",
  },
  {
    title: "Parcel",
    text: "Describe what you are sending. Size (each side up to 100 cm) and weight (up to 2 kg) are required.",
  },
  {
    title: "Schedule",
    text: "Choose a pickup and delivery date, and a morning, afternoon or evening window.",
  },
  {
    title: "Review",
    text: "Review the total and submit. You can then follow the order on the Orders page.",
  },
];
const sameDayFact = {
  title: "Same-day pickup",
  text: "Need it today? Choose same-day pickup when you book. A nearby rider has 10 minutes to accept.",
};
const savedAddressesFact = {
  title: "Saved addresses",
  text: "Save pickup and delivery places on the Saved addresses page and pick them when you book.",
};
const otherFacts = [
  {
    title: "Delivery window",
    text: "Your date and time window set when to expect the delivery. Every status change is logged on the order.",
  },
  {
    title: "Live map",
    text: "When your order is out for delivery, its page shows the rider on a map.",
  },
  {
    title: "Updates",
    text: "Updates about your orders appear under the bell at the top right.",
  },
];
// Pages a member can be sent back to, named as the member knows them.
const returnPages: [RegExp, string][] = [
  [/^\/member\/orders(?:\/|$)/, "Orders"],
  [/^\/member\/bookings\/new$/, "booking"],
  [/^\/member\/bookings\/[^/]+$/, "the order"],
  [/^\/member\/saved-addresses(?:\/|$)/, "Saved addresses"],
  [/^\/member\/(?:profile|notification-preferences|confirm-email)(?:\/|$)/, "Profile"],
];

/** The secondary action: back to the page the member came from, or Home. */
function secondaryAction(returnTo: string) {
  const destination = safeReturnTo(returnTo);
  const pathname = destination.split("?")[0];
  const page = returnPages.find(([pattern]) => pattern.test(pathname));
  if (!page) return { destination: "/member", label: "Go to Home" };
  return { destination, label: `Continue to ${page[1]}` };
}

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0];
}

export function MemberOnboarding({
  returnTo,
  intradayEnabled,
}: {
  returnTo: string;
  intradayEnabled: boolean;
}) {
  const member = useMember();
  const query = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState<string>();
  const [failedDestination, setFailedDestination] = useState<string>();
  useEffect(() => {
    heading.current?.focus();
  }, []);
  // Recorded on the account (POST /me/onboarding/complete), so the guide is not
  // shown again on this or any other device, including the mobile app.
  async function complete(destination: string) {
    if (busy) return;
    setBusy(destination);
    setFailedDestination(undefined);
    try {
      if (member.onboardingCompletedAt == null) {
        await api("/api/customer/me/onboarding/complete", { method: "POST" });
        await query.invalidateQueries({ queryKey: [member.id, "session"] });
      }
      window.location.assign(destination);
    } catch {
      setFailedDestination(destination);
      setBusy(undefined);
    }
  }
  const secondary = secondaryAction(returnTo);
  const continueLater =
    failedDestination === "/member" ? "/member?onboarding=later" : (failedDestination ?? "/member");
  const facts = intradayEnabled
    ? [savedAddressesFact, sameDayFact, ...otherFacts]
    : [savedAddressesFact, ...otherFacts];
  return (
    <div className="auth-page guide-page">
      <section className="card auth-card auth-form" aria-labelledby="delivery-guide-title">
        <div className="auth-head">
          <h1 id="delivery-guide-title" ref={heading} tabIndex={-1}>
            You&apos;re verified, {firstName(member.fullName)}.
          </h1>
          <p>Your DCPH membership is confirmed. You can now book deliveries.</p>
        </div>
        {failedDestination ? (
          // The two actions give way to two exits: try again, or go on.
          <div className="notice notice-danger" role="alert">
            <p>We couldn&apos;t save that you&apos;ve seen this guide.</p>
            <div className="button-row">
              <Button
                small
                busy={busy !== undefined}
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
          <div className="button-row stack-on-phone">
            <Button
              busy={busy === "/member/bookings/new"}
              busyLabel="Saving…"
              disabled={busy !== undefined}
              onClick={() => complete("/member/bookings/new")}
            >
              Book a delivery
            </Button>
            <Button
              variant="secondary"
              busy={busy === secondary.destination}
              busyLabel="Saving…"
              disabled={busy !== undefined}
              onClick={() => complete(secondary.destination)}
            >
              {secondary.label}
            </Button>
          </div>
        )}
        <div className="guide-lists">
          <section aria-labelledby="guide-steps-title">
            <h2 id="guide-steps-title" className="type-heading-2">
              Booking in 4 steps
            </h2>
            <ol className="numbered-steps guide-steps">
              {bookingSteps.map((step) => (
                <li key={step.title}>
                  <p>
                    <strong>{step.title}.</strong> {step.text}
                  </p>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="guide-facts-title">
            <h2 id="guide-facts-title" className="type-heading-2">
              Good to know
            </h2>
            <ul className="guide-facts">
              {facts.map((fact) => (
                <li key={fact.title}>
                  <strong>{fact.title}.</strong> {fact.text}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </section>
    </div>
  );
}
