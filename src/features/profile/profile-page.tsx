"use client";
import { useMember } from "@/features/auth/member-session";
import { PreferenceTable } from "@/features/notifications/preference-table";
import { EmailConfirmationReminder } from "./email-confirmation";
import { AccountCard } from "./account-card";
import { DetailsCard } from "./details-card";
import { OrderStats } from "./order-stats";
import { SecurityCard } from "./security-card";

/**
 * Profile on one page: your details, order counts and your account (download
 * my data, delete account) on the left; sign-in and security and
 * notifications on the right. Pending members get the same page without order counts (the
 * app lets them reach all of it).
 */
export function ProfilePage() {
  const member = useMember();
  return (
    <div className="page profile">
      <div className="page-head">
        <h1>Profile</h1>
      </div>
      <EmailConfirmationReminder />
      <div className="profile-layout">
        <div className="profile-column">
          <DetailsCard />
          {member.registrationStatus === "approved" && <OrderStats />}
          <AccountCard />
        </div>
        <div className="profile-column">
          <SecurityCard />
          <PreferenceTable />
        </div>
      </div>
    </div>
  );
}
