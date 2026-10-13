import { PublicShell } from "@/components/layout/public-shell";
import Link from "next/link";

export default function NotFound() {
  return (
    <PublicShell>
      <section className="starter-page card" aria-labelledby="not-found-title">
        <h1 id="not-found-title">Page not found</h1>
        <p className="muted">Check the address, or go to your orders to find a delivery.</p>
        <div className="actions">
          <Link href="/member/orders" className="button">
            Go to orders
          </Link>
          <Link href="/" className="button secondary">
            Back to website
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
