import { AuthShell } from "@/components/layout/auth-shell";
import { RecoveryForm } from "@/features/auth/recovery-form";
export const metadata = { title: "Reset password" };
export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset password">
      <RecoveryForm />
    </AuthShell>
  );
}
