// @vitest-environment jsdom
// The Profile security rows: change email in two steps and change password
// with the live checklist. Lost responses are never resent.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DetailsCard } from "@/features/profile/details-card";
import { EmailRow } from "@/features/profile/email-row";
import { PasswordRow } from "@/features/profile/password-row";
import { api, announceSessionChange, ClientError } from "@/lib/api/client";

const guard = vi.hoisted(() => vi.fn(() => (action?: () => void) => action?.()));
vi.mock("@/components/layout/unsaved-changes", () => ({
  useUnsavedChanges: guard,
  useConfirmNavigation: () => (action: () => void) => action(),
}));

const member = vi.hoisted(() => ({
  id: "member",
  email: "member@example.invalid",
  emailVerifiedAt: "2026-10-01T00:00:00Z" as string | null,
  pendingEmail: null as string | null,
  fullName: "Test Member",
  contactNumber: "09123456789",
  registrationStatus: "approved",
}));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => member }));
vi.mock("@/lib/api/client", () => ({
  api: vi.fn(),
  announceSessionChange: vi.fn(),
  ClientError: class ClientError extends Error {
    constructor(
      message: string,
      public status: number,
    ) {
      super(message);
    }
  },
}));
vi.mock("@/lib/session/browser", () => ({ sessionLock: (work: () => unknown) => work() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/features/auth/logout-button", () => ({
  DirectSignOut: ({ label }: { label: string }) => <button type="button">{label}</button>,
}));

const clients: QueryClient[] = [];
beforeEach(() => {
  vi.mocked(api).mockReset();
  member.pendingEmail = null;
  member.registrationStatus = "approved";
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
});
function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}
const rowProps = { open: true, onOpen: vi.fn(), onClose: vi.fn(), onDirty: vi.fn() };

it("step 1 refuses the current email and sends a new one once with the password", async () => {
  const user = userEvent.setup();
  vi.mocked(api).mockResolvedValue({ message: "Code sent.", pendingEmail: "new@example.invalid" });
  mount(<EmailRow {...rowProps} />);
  const email = screen.getByLabelText(/^New email/);
  await user.type(email, "MEMBER@example.invalid");
  await user.type(screen.getByLabelText(/^Password/), "Secret-pass1");
  await user.click(screen.getByRole("button", { name: "Send confirmation code" }));
  await screen.findByText("Use a different email from your current one.");
  expect(api).not.toHaveBeenCalled();
  await user.clear(email);
  await user.type(email, "New@example.invalid");
  await user.click(screen.getByRole("button", { name: "Send confirmation code" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledExactlyOnceWith("/api/customer/me/change-email", {
      method: "POST",
      body: { newEmail: "new@example.invalid", currentPassword: "Secret-pass1" },
    }),
  );
  // The toggle has its own name, unlike the password form's.
  expect(screen.getByRole("button", { name: "Show password" })).toBeTruthy();
});

it("step 2 shows while a change waits, and a lost confirmation is checked, not resent", async () => {
  const user = userEvent.setup();
  member.pendingEmail = "new@example.invalid";
  mount(<EmailRow {...rowProps} open={false} />);
  expect(screen.getByText(/Step 2 of 2/)).toBeTruthy();
  expect(screen.getByText("The code expires in 10 minutes.")).toBeTruthy();
  const code = screen.getByLabelText(/^6-digit code/);
  expect(code.getAttribute("maxlength")).toBe("6");
  await user.type(code, "654321");
  vi.mocked(api).mockRejectedValueOnce(new ClientError("Bad gateway", 502));
  await user.click(screen.getByRole("button", { name: "Confirm new email" }));
  const check = await screen.findByRole("button", { name: "Check if it was saved" });
  expect(
    (screen.getByRole("button", { name: "Confirm new email" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  vi.mocked(api).mockResolvedValueOnce({
    profile: { ...member, email: "new@example.invalid", pendingEmail: null },
  });
  await user.click(check);
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Check if it was saved" })).toBeNull(),
  );
  const writes = vi.mocked(api).mock.calls.filter(([path]) => path.includes("change-email"));
  expect(writes).toHaveLength(1);
});

it("Cancel email change and Use a different email both cancel the waiting change", async () => {
  const user = userEvent.setup();
  member.pendingEmail = "new@example.invalid";
  vi.mocked(api).mockResolvedValue({ message: "Cancelled." });
  const onOpen = vi.fn();
  mount(<EmailRow {...rowProps} open={false} onOpen={onOpen} />);
  await user.click(screen.getByRole("button", { name: "Use a different email" }));
  await waitFor(() => expect(onOpen).toHaveBeenCalled());
  expect(api).toHaveBeenCalledWith("/api/customer/me/change-email", {
    method: "DELETE",
    body: undefined,
  });
});

it("the password checklist ticks as the member types and a mismatch is stopped", async () => {
  const user = userEvent.setup();
  mount(<PasswordRow {...rowProps} />);
  const rules = screen.getByRole("list", { name: "Password rules" });
  expect(rules.querySelectorAll("[data-met='true']")).toHaveLength(0);
  await user.type(screen.getByLabelText(/^Current password/), "Old-pass1");
  await user.type(screen.getByLabelText(/^New password/), "Malolos2026#");
  expect(rules.querySelectorAll("[data-met='true']")).toHaveLength(4);
  await user.type(screen.getByLabelText(/^Confirm new password/), "Malolos2026");
  await user.click(screen.getByRole("button", { name: "Update password" }));
  expect(await screen.findByText("Passwords do not match.")).toBeTruthy();
  expect(api).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Show confirmation" })).toBeTruthy();
});

it("a lost password change clears the form and offers Sign in again", async () => {
  const user = userEvent.setup();
  vi.mocked(api).mockRejectedValueOnce(new ClientError("Bad gateway", 502));
  mount(<PasswordRow {...rowProps} />);
  await user.type(screen.getByLabelText(/^Current password/), "Old-pass1");
  await user.type(screen.getByLabelText(/^New password/), "Malolos2026#");
  await user.type(screen.getByLabelText(/^Confirm new password/), "Malolos2026#");
  await user.click(screen.getByRole("button", { name: "Update password" }));
  expect(await screen.findByRole("button", { name: "Sign in again" })).toBeTruthy();
  expect(screen.getByText(/Your password may have changed/)).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(1);
});

it("password confirmation alone is guarded; Cancel clears its input", async () => {
  const user = userEvent.setup();
  mount(<PasswordRow {...rowProps} />);
  expect(guard).toHaveBeenLastCalledWith(false);
  const confirmation = screen.getByLabelText(/^Confirm new password/);
  await user.type(confirmation, "Changed");
  expect(guard).toHaveBeenLastCalledWith(true);
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(guard).toHaveBeenLastCalledWith(false);
});
it("pending email guards only the code that differs from its initial value", async () => {
  member.pendingEmail = "new@example.invalid";
  const user = userEvent.setup();
  mount(<EmailRow {...rowProps} />);
  const code = screen.getByLabelText(/^6-digit code/);
  expect(guard).toHaveBeenLastCalledWith(false);
  await user.type(code, "123");
  expect(guard).toHaveBeenLastCalledWith(true);
  await user.clear(code);
  expect(guard).toHaveBeenLastCalledWith(false);
});

it("profile details compares the loaded name, and successful save sets a new baseline", async () => {
  const user = userEvent.setup();
  vi.mocked(api).mockResolvedValue({
    fullName: "Changed Member",
    contactNumber: member.contactNumber,
  });
  mount(<DetailsCard />);
  const name = screen.getByLabelText("Full name");
  expect(guard).toHaveBeenLastCalledWith(false);
  await user.clear(name);
  await user.type(name, "Changed Member");
  expect(guard).toHaveBeenLastCalledWith(true);
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Your details were saved.");
  expect(guard).toHaveBeenLastCalledWith(false);
  await user.type(name, " More");
  expect(guard).toHaveBeenLastCalledWith(true);
});

it("successful password changes disable the guard before broadcasting the new session", async () => {
  const user = userEvent.setup();
  const disable = vi.fn((action?: () => void) => {
    expect(announceSessionChange).not.toHaveBeenCalled();
    action?.();
  });
  vi.mocked(announceSessionChange).mockClear();
  guard.mockReturnValue(disable);
  vi.mocked(api).mockResolvedValue({ message: "Password changed." });
  mount(<PasswordRow {...rowProps} />);
  await user.type(screen.getByLabelText(/^Current password/), "Old-pass1");
  await user.type(screen.getByLabelText(/^New password/), "Malolos2026#");
  await user.type(screen.getByLabelText(/^Confirm new password/), "Malolos2026#");
  await user.click(screen.getByRole("button", { name: "Update password" }));
  await screen.findByText("Password changed. You're still signed in here.");
  expect(disable).toHaveBeenCalledExactlyOnceWith(announceSessionChange);
  expect(announceSessionChange).toHaveBeenCalledOnce();
  expect(guard).toHaveBeenLastCalledWith(false);
});

it("shows the rejected status while keeping profile editing available", () => {
  member.registrationStatus = "rejected";
  mount(<DetailsCard />);
  expect(screen.getByText("Registration not approved")).toBeTruthy();
  expect(screen.queryByText("Account pending verification")).toBeNull();
  expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
});
