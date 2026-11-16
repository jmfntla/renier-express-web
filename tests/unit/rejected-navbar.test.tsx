// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemberNavbar } from "@/components/layout/member-navbar";
const member = vi.hoisted(() => ({ registrationStatus: "rejected" }));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => member }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/member/profile",
  useSearchParams: () => new URLSearchParams("notifications=open"),
}));
vi.mock("@/components/brand/logo", () => ({ Logo: () => <span>Logo</span> }));
vi.mock("@/components/layout/account-menu", () => ({
  AccountMenu: () => <button>Account</button>,
}));
vi.mock("@/components/layout/order-search", () => ({
  OrderSearch: () => <input aria-label="Order search" />,
}));
vi.mock("@/features/notifications/notification-bell", () => ({
  NotificationBell: () => <button>Notifications</button>,
}));
afterEach(cleanup);
it.each(["rejected", "pending", "approved"])("limits navbar features for %s members", (status) => {
  member.registrationStatus = status;
  render(<MemberNavbar />);
  expect(Boolean(screen.queryByRole("button", { name: "Notifications" }))).toBe(
    status !== "rejected",
  );
  expect(Boolean(screen.queryByRole("textbox", { name: "Order search" }))).toBe(
    status === "approved",
  );
  expect(screen.getByRole("button", { name: "Account" })).toBeTruthy();
});
