import { requirePageSession } from "@/lib/server/session";
import { MemberOnboarding } from "@/features/auth/member-onboarding";
import { safeReturnTo } from "@/lib/api/contracts";
import { intradayEnabled } from "@/lib/server/env";
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  await requirePageSession("/member/onboarding");
  return (
    <MemberOnboarding
      returnTo={safeReturnTo((await searchParams).returnTo)}
      intradayEnabled={intradayEnabled()}
    />
  );
}
