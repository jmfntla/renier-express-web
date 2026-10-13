import Link from "next/link";

export function StarterPage({
  title,
  href = "/member",
  backLabel = "Back to home",
}: {
  title: string;
  description?: string;
  href?: string;
  backLabel?: string;
}) {
  return (
    <section className="starter-page">
      <div className="card">
        <h1>{title}</h1>
        <p className="muted">
          This service is not available on the website yet. Please use the mobile app for now.
        </p>
        <div className="actions">
          <Link className="button secondary" href={href}>
            {backLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
