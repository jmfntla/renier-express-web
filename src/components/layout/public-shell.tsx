"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { SiteFooter } from "./site-footer";

/**
 * The signed-out frame: logo (to Sign in), Help, Android app (in the footer
 * only on a phone, where the bar has no room), and Sign in except on the Sign
 * in page itself. `minimal` keeps only the logo, for account states.
 */
export function PublicShell({
  children,
  minimal = false,
}: {
  children: React.ReactNode;
  minimal?: boolean;
}) {
  const pathname = usePathname();
  const onHelp = pathname === "/help-faqs";
  const onDownload = pathname === "/download";
  return (
    <div className="shell">
      <header className="public-bar">
        <div className="public-bar-inner">
          <Logo href={minimal ? "/" : "/login"} />
          {!minimal && (
            <nav className="public-bar-links" aria-label="Main">
              {onHelp ? (
                <span className="navbar-link" aria-current="page">
                  Help
                </span>
              ) : (
                <Link className="navbar-link" href="/help-faqs">
                  Help
                </Link>
              )}
              {onDownload ? (
                <span className="navbar-link public-bar-app" aria-current="page">
                  Android app
                </span>
              ) : (
                <Link className="navbar-link public-bar-app" href="/download">
                  Android app
                </Link>
              )}
              {pathname !== "/login" && (
                <ButtonLink href="/login" variant="secondary" small>
                  Sign in
                </ButtonLink>
              )}
            </nav>
          )}
        </div>
      </header>
      <main id="main-content" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
