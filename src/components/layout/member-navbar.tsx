"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { useMember } from "@/features/auth/member-session";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { AccountMenu } from "./account-menu";
import { OrderSearch } from "./order-search";

const pages = [
  { href: "/member", label: "Home", sections: [] as string[] },
  { href: "/member/orders", label: "Orders", sections: ["/member/orders", "/member/bookings"] },
  {
    href: "/member/saved-addresses",
    label: "Saved addresses",
    sections: ["/member/saved-addresses"],
  },
];

// Booking is its own task, so no page link is marked there (Figma 11 and 12),
// while an order's page belongs to Orders.
const BOOKING_PATH = "/member/bookings/new";

function inSection(pathname: string, sections: string[]) {
  if (pathname === BOOKING_PATH) return false;
  return sections.some((section) => pathname === section || pathname.startsWith(`${section}/`));
}

/**
 * The member navbar (Figma C / Navbar / Desktop 35:43 and Phone 35:72). On
 * desktop a white pill floats over the page; on phones it is a solid bar with
 * the logo, bell and account, then the search, then the page links. The inbox
 * and the account menu are never open together.
 */
export function MemberNavbar() {
  const member = useMember();
  const approved = member.registrationStatus === "approved";
  const pathname = usePathname();
  const params = useSearchParams();
  const route = `${pathname}?${params}`;
  // ?notifications=open opens the inbox once per route (the old Notifications page redirects here).
  const [overlay, setOverlay] = useState<{ route: string; name: "inbox" | "account" | null }>();
  const requested = params.get("notifications") === "open" ? "inbox" : null;
  const current = overlay?.route === route ? overlay.name : requested;
  const setInbox = useCallback(
    (open: boolean) => setOverlay({ route, name: open ? "inbox" : null }),
    [route],
  );
  const setAccount = useCallback(
    (open: boolean) => setOverlay({ route, name: open ? "account" : null }),
    [route],
  );
  return (
    <header className="navbar-frame">
      <div className="navbar">
        <div className="navbar-logo">
          <Logo />
        </div>
        {approved && (
          <nav className="navbar-links" aria-label="Main">
            {pages.map((page) => {
              if (pathname === page.href)
                return (
                  <span key={page.href} className="navbar-link" aria-current="page">
                    {page.label}
                  </span>
                );
              const section = inSection(pathname, page.sections);
              return (
                <Link
                  key={page.href}
                  href={page.href}
                  className="navbar-link"
                  aria-current={section ? "location" : undefined}
                >
                  {page.label}
                </Link>
              );
            })}
          </nav>
        )}
        {approved && (
          <div className="navbar-search">
            <OrderSearch />
          </div>
        )}
        <div className="navbar-tools">
          {member.registrationStatus !== "rejected" && (
            <NotificationBell open={current === "inbox"} onOpenChange={setInbox} />
          )}
          <AccountMenu open={current === "account"} onOpenChange={setAccount} />
        </div>
      </div>
    </header>
  );
}
