"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useMember } from "@/features/auth/member-session";

// The reminder's code form and its validation load only for a member whose
// email is unconfirmed, so Home and Pending approval stay light for everyone
// else (W8 page-speed budgets).
const EmailConfirmationReminder = dynamic(() =>
  import("./email-confirmation").then((module) => module.EmailConfirmationReminder),
);

/** The email reminder, loaded on demand. */
export function EmailReminder({ compact = false }: { compact?: boolean }) {
  const member = useMember();
  // Read once: the reminder stays mounted after confirming to say "Email confirmed."
  const [unconfirmed] = useState(member.emailVerifiedAt === null);
  if (!unconfirmed) return null;
  return <EmailConfirmationReminder compact={compact} />;
}
