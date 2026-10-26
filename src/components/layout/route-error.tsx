"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/**
 * A page that failed to load (shell-and-public.md §4.11). Try again re-renders
 * the route; nothing a member submitted is sent again.
 */
export function RouteError({
  reset,
  escape,
}: {
  /** Re-renders the route in place; without it, Try again reloads the page. */
  reset?: () => void;
  escape: { href: string; label: string };
}) {
  const router = useRouter();
  return (
    <section className="page page-narrow state-page" aria-labelledby="recovery-title">
      <h1 id="recovery-title">This page could not be loaded</h1>
      <p className="muted">
        Try again. If you were booking or changing something, check the Orders page before you
        submit it again.
      </p>
      <div className="button-row stack-on-phone">
        <Button
          onClick={() => {
            if (!reset) {
              window.location.reload();
              return;
            }
            router.refresh();
            reset();
          }}
        >
          Try again
        </Button>
        {/* A full load, so a failed client router recovers too. */}
        <a className="button button-text" href={escape.href}>
          {escape.label}
        </a>
      </div>
    </section>
  );
}
