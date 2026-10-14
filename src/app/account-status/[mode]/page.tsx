import { redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/auth-shell";
import { LogoutButton } from "@/features/auth/logout-button";
import { pageSession } from "@/lib/server/session";
import { ApiError } from "@/lib/server/http";
export const dynamic = "force-dynamic";
export default async function AccountStatusPage() {
  const session = await pageSession().catch((error) => {
    if (error instanceof ApiError && [401, 403].includes(error.status)) redirect("/login");
    throw error;
  });
  if (session.profile.registrationStatus !== "rejected") redirect("/member");
  return (
    <AuthShell title="Registration not approved">
      <p>
        {session.profile.rejectionReason ||
          "Your membership could not be verified. Please contact the Renier Express team that provided your registration details."}
      </p>
      <LogoutButton />
    </AuthShell>
  );
}
