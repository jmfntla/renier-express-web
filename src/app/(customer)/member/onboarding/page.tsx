import { requirePageSession } from "@/lib/server/session";
import { MemberOnboarding } from "@/features/auth/member-onboarding";
import { safeReturnTo } from "@/lib/api/contracts";
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  await requirePageSession("/member/onboarding");
  return <MemberOnboarding returnTo={safeReturnTo((await searchParams).returnTo)} />;
}
