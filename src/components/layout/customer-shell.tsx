"use client";
import { ConnectivityNotice } from "@/features/auth/connectivity";
import { useSessionProblem } from "@/features/auth/member-session";
import { MemberNavbar } from "./member-navbar";
import { SiteFooter } from "./site-footer";

/** The signed-in frame: navbar, offline bar, the page, and the footer. */
export function CustomerShell({ children }: { children: React.ReactNode }) {
  const problem = useSessionProblem();
  return (
    <div className="shell">
      <MemberNavbar />
      <div className="shell-notices">
        <ConnectivityNotice />
        {problem && (
          <div className="offline-bar" role="status">
            Connection interrupted. Your account status could not be refreshed.
          </div>
        )}
      </div>
      <main id="main-content" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
