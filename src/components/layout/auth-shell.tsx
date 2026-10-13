import { PublicShell } from "./public-shell";
export function AuthShell({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <PublicShell>
      <section className={`auth-card card ${wide ? "wide" : ""}`}>
        <h1>{title}</h1>
        {children}
      </section>
    </PublicShell>
  );
}
