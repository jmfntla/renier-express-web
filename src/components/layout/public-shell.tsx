import { Wordmark } from "@/components/brand/wordmark";
import Link from "next/link";

export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="public-header">
        <Wordmark />
        <Link className="text-link" href="/help-faqs">
          Help
        </Link>
      </header>
      <main id="main-content" className="landing">
        {children}
      </main>
      <footer className="public-footer">
        <span>Renier Express</span>
        <nav aria-label="Legal">
          <Link href="/delivery-guidelines">Delivery guidelines</Link>
          <Link href="/terms-of-service">Terms of Service</Link>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/contact-support">Contact support</Link>
        </nav>
      </footer>
    </>
  );
}
