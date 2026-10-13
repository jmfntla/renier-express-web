import { requirePageSession } from "@/lib/server/session";
import { PendingApproval } from "@/features/auth/pending-approval";
import { MemberDashboard } from "@/features/bookings/member-dashboard";
import { queryV1Enabled } from "@/lib/server/env";
export default async function MemberHomePage() {
  const { profile } = await requirePageSession("/member", true);
  if (profile.registrationStatus === "pending") return <PendingApproval />;
  return <MemberDashboard queryV1={queryV1Enabled()} />;
}
