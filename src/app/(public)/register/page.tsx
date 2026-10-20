import { redirectSignedIn } from "@/lib/server/session";
import { AuthShell } from "@/components/layout/auth-shell";
import { RegistrationForm } from "@/features/auth/registration-form";
export const metadata = { title: "Create account" };
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; token?: string }>;
}) {
  await redirectSignedIn();
  const params = await searchParams;
  return (
    <AuthShell title="Create account" wide>
      <RegistrationForm initialCode={params.code ?? params.token ?? ""} />
    </AuthShell>
  );
}
