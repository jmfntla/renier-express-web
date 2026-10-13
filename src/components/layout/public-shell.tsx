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
          <Link href="/terms-of-service">Terms of service</Link>
          <Link href="/privacy-policy">Privacy policy</Link>
        </nav>
      </footer>
    </>
  );
}
