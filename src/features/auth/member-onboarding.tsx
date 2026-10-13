"use client";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useMember } from "./member-session";
import { safeReturnTo } from "@/lib/api/contracts";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}
const key = (id: string) => `renier-onboarding-v1:${id}`;
export function OnboardingPrompt() {
  const member = useMember();
  const visible = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key(member.id)) !== "complete";
      } catch {
        return true;
      }
    },
    () => false,
  );
  return visible ? (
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
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  function complete(destination: string) {
    try {
      localStorage.setItem(key(member.id), "complete");
    } catch {
      /* Optional convenience; navigation must still work. */
    }
    window.location.assign(destination);
  }
  const destination = safeReturnTo(returnTo);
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
      <div className="actions">
        <button className="button" onClick={() => complete("/member/bookings/new")}>
          Book a delivery
        </button>
        <button className="button secondary" onClick={() => complete(destination)}>
          {destination === "/member" ? "Explore" : "Continue to your page"}
        </button>
      </div>
    </section>
  );
}
