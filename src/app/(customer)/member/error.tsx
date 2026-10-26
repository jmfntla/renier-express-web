"use client";

import { usePathname } from "next/navigation";
import { RouteError } from "@/components/layout/route-error";

// Below the member layout, so the navbar, bell and account menu survive a
// route error. On Home the escape is the Orders page, so it never reloads the
// failing page.
export default function MemberError({ reset }: { reset: () => void }) {
  const pathname = usePathname();
  const escape =
    pathname === "/member"
      ? { href: "/member/orders", label: "Go to the Orders page" }
      : { href: "/member", label: "Go to Home" };
  return <RouteError reset={reset} escape={escape} />;
}
