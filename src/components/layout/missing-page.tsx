import { ButtonLink } from "@/components/ui/button";

/** The missing-page body; signed-in members are sent Home, visitors to Sign in. */
export function MissingPage({ member }: { member: boolean }) {
  return (
    <section className="page page-narrow state-page" aria-labelledby="not-found-title">
      <h1 id="not-found-title">Page not found</h1>
      <p className="muted">
        {member
          ? "Check the address, or go to Home."
          : "Check the address, or sign in to see your deliveries."}
      </p>
      <div className="button-row stack-on-phone">
        {member ? (
          <ButtonLink href="/member">Go to Home</ButtonLink>
        ) : (
          <ButtonLink href="/login">Sign in</ButtonLink>
        )}
      </div>
    </section>
  );
}
