import { headers } from "next/headers";
import { CustomerShell } from "@/components/layout/customer-shell";
import { MemberSession } from "@/features/auth/member-session";
import { requirePageSession } from "@/lib/server/session";
import { safeReturnTo } from "@/lib/api/contracts";
export const dynamic = "force-dynamic";
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  // Set by src/proxy.ts on every request, so a caller cannot supply it.
  const requested = safeReturnTo((await headers()).get("x-renier-path"));
  const { profile } = await requirePageSession(requested, true);
  return (
    <MemberSession key={profile.id} profile={profile}>
      <CustomerShell>{children}</CustomerShell>
    </MemberSession>
  );
}
