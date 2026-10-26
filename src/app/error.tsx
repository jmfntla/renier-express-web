"use client";

import { PublicShell } from "@/components/layout/public-shell";
import { RouteError } from "@/components/layout/route-error";

// Above every layout (a session or server outage): Try again reloads the
// document, so a failed server render and the client router both recover.
export default function ErrorPage() {
  return (
    <PublicShell>
      <RouteError escape={{ href: "/", label: "Go to Home" }} />
    </PublicShell>
  );
}
