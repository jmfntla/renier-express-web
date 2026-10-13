"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "./member-session";
import { api } from "@/lib/api/client";
import { safeReturnTo } from "@/lib/api/contracts";

/** Offers the guide again to a member who chose to see it later. */
export function OnboardingPrompt() {
  const member = useMember();
  return member.onboardingCompletedAt === null ? (
    <p className="section-gap">
      <Link className="text-link" href="/member/onboarding">
        How to book and track a delivery
      </Link>
    </p>
  ) : null;
}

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
    <section className="card delivery-guide" aria-labelledby="delivery-guide-title">
      <p className="eyebrow">Delivery guide</p>
      <h1 id="delivery-guide-title" ref={heading} tabIndex={-1}>
        How to book and track a delivery
      </h1>
      <p className="guide-intro">
        Everything you need for a smooth booking, from preparing the parcel to following delivery
        updates.
      </p>
      <ol className="guide-steps">
        {steps.map((step, index) => (
          <li key={step.title}>
            <span aria-hidden="true">{index + 1}</span>
            <div>
              <h2>{step.title}</h2>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {failedDestination && (
        <div className="notice danger" role="alert">
          <p>We could not save that you have read this guide. Try again, or continue for now.</p>
          <Link className="text-link" href={continueLater}>
            Continue without saving
          </Link>
        </div>
      )}
      <div className="actions">
        <button className="button" disabled={busy} onClick={() => complete("/member/bookings/new")}>
          Book a delivery
        </button>
        <button className="button secondary" disabled={busy} onClick={() => complete(destination)}>
          {destination === "/member" ? "Go to Home" : "Continue to your page"}
        </button>
      </div>
    </section>
  );
}
