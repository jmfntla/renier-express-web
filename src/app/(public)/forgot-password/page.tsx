import { redirectSignedIn } from "@/lib/server/session";
import { AuthShell } from "@/components/layout/auth-shell";
import { RecoveryForm } from "@/features/auth/recovery-form";
export const metadata = { title: "Reset password" };
export default async function ForgotPasswordPage() {
  await redirectSignedIn();
  return (
    <AuthShell title="Reset password">
      <RecoveryForm />
    </AuthShell>
  );
}
