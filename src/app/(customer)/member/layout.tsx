import { CustomerShell } from "@/components/layout/customer-shell";
import { MemberSession } from "@/features/auth/member-session";
import { requirePageSession } from "@/lib/server/session";
import { queryV1Enabled } from "@/lib/server/env";
export const dynamic = "force-dynamic";
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requirePageSession("/member", true);
  return (
    <MemberSession key={profile.id} profile={profile}>
      <CustomerShell queryV1={queryV1Enabled()}>{children}</CustomerShell>
    </MemberSession>
  );
}
