import { MissingPage } from "@/components/layout/missing-page";
import { SiteShell } from "@/components/layout/site-shell";
import { optionalPageSession } from "@/lib/server/session";

export const metadata = { title: "Page not found" };

/** Unmatched URLs. A signed-in member keeps the member navbar. */
export default async function NotFound() {
  const session = await optionalPageSession();
  const member = session?.profile.registrationStatus === "approved";
  return (
    <SiteShell>
      <MissingPage member={member} />
    </SiteShell>
  );
}
