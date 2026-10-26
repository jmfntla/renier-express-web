import { PublicShell } from "./public-shell";

/**
 * One centred card for sign-in, registration, password reset and the account
 * states (Figma 01, 21 to 25, 35 to 39). Each form renders its own heading,
 * because the heading changes with the step. `minimal` keeps only the logo.
 */
export function AuthShell({
  children,
  minimal = false,
}: {
  children: React.ReactNode;
  minimal?: boolean;
}) {
  return (
    <PublicShell minimal={minimal}>
      <div className="auth-page">
        <section className="card auth-card">{children}</section>
      </div>
    </PublicShell>
  );
}
