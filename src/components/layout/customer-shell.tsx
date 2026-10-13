"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/wordmark";
import { MemberAvatar } from "@/components/brand/member-avatar";
import { useMember } from "@/features/auth/member-session";
import { LogoutButton } from "@/features/auth/logout-button";

import { UnreadIndicator } from "@/features/notifications/unread-indicator";

const items = [
  { href: "/member", label: "Home", sections: [] },
  { href: "/member/orders", label: "Orders", sections: ["/member/orders", "/member/bookings"] },
  {
    href: "/member/saved-addresses",
    label: "Saved addresses",
    sections: ["/member/saved-addresses"],
  },
];

export function CustomerShell({
  children,
  queryV1 = false,
}: {
  children: React.ReactNode;
  queryV1?: boolean;
}) {
  const pathname = usePathname();
  const profile = useMember();
  const [accountOpen, setAccountOpen] = useState(false);
  const account = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!accountOpen) return;
    function outside(event: PointerEvent) {
      if (
        !account.current?.contains(event.target as Node) &&
        !(event.target as Element).closest("dialog")
      )
        setAccountOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        setAccountOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [accountOpen]);
  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="website-nav">
          <Wordmark />
          <nav className="nav-links" aria-label="Customer navigation">
            {items
              .filter(
                (item) =>
                  profile.registrationStatus === "approved" ||
                  ["/member", "/member/profile"].includes(item.href),
              )
              .map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-link"
                  aria-current={
                    pathname === item.href
                      ? "page"
                      : item.sections.some(
                            (section) => pathname === section || pathname.startsWith(section + "/"),
                          )
                        ? "location"
                        : undefined
                  }
                >
                  {item.label}
                </Link>
              ))}
          </nav>
          <div className="header-utilities">
            <Link className="header-help" href="/help-faqs">
              Help
            </Link>
            {profile.registrationStatus === "approved" && <UnreadIndicator enabled={queryV1} />}
            <div
              className="account-control"
              ref={account}
              onBlur={(event) => {
                if (
                  !event.currentTarget.querySelector("dialog[open]") &&
                  !event.currentTarget.contains(event.relatedTarget as Node)
                )
                  setAccountOpen(false);
              }}
            >
              <button
                ref={trigger}
                className="account-trigger"
                aria-label="Account"
                aria-expanded={accountOpen}
                aria-controls="account-links"
                onClick={() => setAccountOpen(!accountOpen)}
              >
                <MemberAvatar name={profile.fullName} url={profile.avatarUrl} />
                <span className="account-name">{profile.fullName}</span>
                <span aria-hidden="true">⌄</span>
              </button>
              {accountOpen && (
                <div id="account-links" className="account-dropdown">
                  <p className="account-identity">{profile.fullName}</p>
                  <Link href="/member/profile" onClick={() => setAccountOpen(false)}>
                    Your profile
                  </Link>
                  {profile.registrationStatus === "approved" && (
                    <Link
                      href="/member/notification-preferences"
                      onClick={() => setAccountOpen(false)}
                    >
                      Notification preferences
                    </Link>
                  )}
                  <Link href="/help-faqs" onClick={() => setAccountOpen(false)}>
                    Help
                  </Link>
                  <LogoutButton />
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <main id="main-content" className="workspace-main">
        {children}
      </main>
    </div>
  );
}
