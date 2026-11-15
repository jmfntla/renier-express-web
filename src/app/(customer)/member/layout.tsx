import { headers } from "next/headers";
import { CustomerShell } from "@/components/layout/customer-shell";
import { PublicShell } from "@/components/layout/public-shell";
import { MemberSession } from "@/features/auth/member-session";
import { requirePageSession, TERMS_UPDATE_PATH } from "@/lib/server/session";
import { safeReturnTo } from "@/lib/api/contracts";
export const dynamic = "force-dynamic";
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  // Set by src/proxy.ts on every request, so a caller cannot supply it.
  const path = (await headers()).get("x-renier-path") ?? "/member";
  const requested = safeReturnTo(path);
  // The raw path, because the gate's own returnTo query is not a safe return path.
  const termsUpdate = new URL(path, "https://local.invalid").pathname === TERMS_UPDATE_PATH;
  const { profile } = await requirePageSession(requested, true, { termsUpdate });
  // Until new terms are accepted nothing else is reachable, so the member
  // navigation would only lead back here.
  const Shell = profile.termsAcceptanceRequired === true ? MinimalShell : CustomerShell;
  return (
    <MemberSession key={profile.id} profile={profile}>
      <Shell>{children}</Shell>
    </MemberSession>
  );
}

function MinimalShell({ children }: { children: React.ReactNode }) {
  return <PublicShell minimal>{children}</PublicShell>;
}
