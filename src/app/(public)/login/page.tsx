import { redirectSignedIn } from "@/lib/server/session";
import { AuthShell } from "@/components/layout/auth-shell";
import { LoginForm } from "@/features/auth/login-form";
import { safeReturnTo } from "@/lib/api/contracts";
export const metadata = { title: "Sign in" };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  await redirectSignedIn();
  return (
    <AuthShell>
      <LoginForm returnTo={safeReturnTo((await searchParams).returnTo)} />
    </AuthShell>
  );
}
