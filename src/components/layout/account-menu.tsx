"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { MemberAvatar } from "@/components/brand/member-avatar";
import { Icon } from "@/components/ui/icon";
import { useMember } from "@/features/auth/member-session";
import { LogoutButton } from "@/features/auth/logout-button";

const links = [
  { href: "/member/profile", label: "Profile" },
  { href: "/help-faqs", label: "Help" },
  { href: "/download", label: "Android app" },
];

/**
 * Account menu (ui-structure.md reconciled decisions): the email as the
 * identity line, Profile, Help, Android app and Sign out. A link to the page you are on is
 * shown as the current page, not as a link to itself.
 */
export function AccountMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const member = useMember();
  const pathname = usePathname();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dialogOpen = () => Boolean(document.querySelector("dialog[open]"));
    function outside(event: PointerEvent) {
      if (dialogOpen()) return;
      if (!container.current?.contains(event.target as Node)) onOpenChange(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || dialogOpen()) return;
      onOpenChange(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, onOpenChange]);

  return (
    <div
      className="account"
      ref={container}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!open || !next || document.querySelector("dialog[open]")) return;
        if (!event.currentTarget.contains(next)) onOpenChange(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="account-trigger"
        aria-label="Account"
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => onOpenChange(!open)}
      >
        <MemberAvatar name={member.fullName} url={member.avatarUrl} />
        <Icon name="chevron" size={16} className="account-chevron" />
      </button>
      {open && (
        <div id="account-menu" className="account-menu overlay">
          <p className="account-identity">
            <span className="muted type-caption">Signed in as</span>
            <span className="account-email">{member.email}</span>
          </p>
          <ul>
            {links.map((link) => (
              <li key={link.href}>
                {pathname === link.href ? (
                  <span className="menu-item" aria-current="page">
                    {link.label}
                  </span>
                ) : (
                  <Link className="menu-item" href={link.href} onClick={() => onOpenChange(false)}>
                    {link.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <div className="account-menu-end">
            <LogoutButton />
          </div>
        </div>
      )}
    </div>
  );
}
