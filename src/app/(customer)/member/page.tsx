import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/server/session";
import { PendingApproval } from "@/features/auth/pending-approval";
import { MemberDashboard } from "@/features/bookings/member-dashboard";
import { queryV1Enabled } from "@/lib/server/env";
export default async function MemberHomePage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const { profile } = await requirePageSession("/member", true);
  if (profile.registrationStatus === "pending") return <PendingApproval />;
  // As in the mobile app, a newly approved member sees the delivery guide once,
  // until they finish or skip it. Null means the account has not done either;
  // "later" lets them through if saving that choice failed.
  if (profile.onboardingCompletedAt === null && (await searchParams).onboarding !== "later") {
    redirect("/member/onboarding");
  }
  return <MemberDashboard queryV1={queryV1Enabled()} />;
}
