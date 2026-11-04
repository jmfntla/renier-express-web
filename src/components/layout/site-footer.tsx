"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/download", label: "Android app" },
  { href: "/delivery-guidelines", label: "Delivery guidelines" },
  { href: "/terms-of-service", label: "Terms of Service" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/contact-support", label: "Support" },
];

/** One footer on every page. Help is not here: it is in the header or the account menu. */
export function SiteFooter() {
  const pathname = usePathname();
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span className="site-footer-name">Renier Express</span>
        <nav aria-label="Information">
          <ul>
            {links.map((link) => (
              <li key={link.href}>
                {pathname === link.href ? (
                  <span aria-current="page">{link.label}</span>
                ) : (
                  <Link href={link.href}>{link.label}</Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
