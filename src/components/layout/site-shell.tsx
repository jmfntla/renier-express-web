import { CustomerShell } from "./customer-shell";
import { PublicShell } from "./public-shell";
import { MemberSession } from "@/features/auth/member-session";
import { optionalPageSession } from "@/lib/server/session";

/**
 * The shell for pages open to everyone (Help, guidelines, legal, Support,
 * missing pages): a signed-in member keeps the member navbar; everyone else
 * gets the public header.
 */
export async function SiteShell({ children }: { children: React.ReactNode }) {
  const session = await optionalPageSession();
  const member =
    session && ["approved", "pending"].includes(session.profile.registrationStatus)
      ? session.profile
      : undefined;
  if (!member) return <PublicShell>{children}</PublicShell>;
  return (
    <MemberSession key={member.id} profile={member}>
      <CustomerShell>{children}</CustomerShell>
    </MemberSession>
  );
}
