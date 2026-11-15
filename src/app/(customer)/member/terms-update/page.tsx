import { redirect } from "next/navigation";
import { memberDestination, safeReturnTo } from "@/lib/api/contracts";
import { TermsUpdate } from "@/features/auth/terms-update";
import { requirePageSession, TERMS_UPDATE_PATH } from "@/lib/server/session";

export const metadata = { title: "Updated terms" };

/**
 * Where the terms gate sends a member who has not accepted the current terms
 * (renier-express terms_update_screen.dart). Once accepted, or when nothing
 * is waiting, the member goes on to the page they asked for.
 */
export default async function TermsUpdatePage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { profile } = await requirePageSession(TERMS_UPDATE_PATH, true, { termsUpdate: true });
  const requested = safeReturnTo((await searchParams).returnTo);
  const onThisPage = new URL(requested, "https://local.invalid").pathname === TERMS_UPDATE_PATH;
  const returnTo = onThisPage ? "/member" : requested;
  if (profile.termsAcceptanceRequired !== true) redirect(memberDestination(profile, returnTo));
  return <TermsUpdate currentVersion={profile.currentTermsVersion ?? null} returnTo={returnTo} />;
}
