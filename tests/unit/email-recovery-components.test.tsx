// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RecoveryForm } from "@/features/auth/recovery-form";
import { ConfirmEmailForm, EmailConfirmationReminder } from "@/features/profile/email-confirmation";
import { api } from "@/lib/api/client";

const member = vi.hoisted(() => ({
  id: "member",
  email: "member@example.invalid",
  emailVerifiedAt: null as string | null,
}));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => member }));
vi.mock("@/lib/api/client", () => ({ api: vi.fn() }));
const clients: QueryClient[] = [];
beforeEach(() => {
  member.emailVerifiedAt = null;
  vi.mocked(api).mockReset();
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
});
function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return {
    client,
    ...render(<QueryClientProvider client={client}>{element}</QueryClientProvider>),
  };
}
it("requests and replaces a reset code, validates passwords, preserves errors and finishes", async () => {
  const user = userEvent.setup();
  vi.mocked(api).mockRejectedValueOnce(new Error("Please wait before trying again."));
  mount(<RecoveryForm />);
  await user.click(screen.getByRole("button", { name: "Send code" }));
  expect(api).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Email"), "Member@example.invalid");
  await user.click(screen.getByRole("button", { name: "Send code" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Please wait before trying again.");
  vi.mocked(api).mockResolvedValue({ message: "Code sent." });
  await user.click(screen.getByRole("button", { name: "Send code" }));
  const heading = await screen.findByRole("heading", { name: "Check your email" });
  expect(document.activeElement).toBe(heading);
  expect(api).toHaveBeenLastCalledWith("/api/auth/forgot-password", {
    method: "POST",
    body: { email: "member@example.invalid" },
  });
  await user.click(screen.getByRole("button", { name: "Request a new code" }));
  expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("member@example.invalid");
  await user.click(screen.getByRole("button", { name: "Send code" }));
  await screen.findByLabelText("6-digit code");
  await user.type(screen.getByLabelText("6-digit code"), "654321");
  await user.type(screen.getByLabelText("New password"), "Replacement-pass1");
  const confirm = screen.getByLabelText("Confirm new password");
  await user.type(confirm, "Different-pass1");
  await user.click(screen.getByRole("button", { name: "Set new password" }));
  await screen.findByText("Passwords do not match.");
  expect(api).toHaveBeenCalledTimes(3);
  await user.clear(confirm);
  await user.type(confirm, "Replacement-pass1");
  vi.mocked(api).mockRejectedValueOnce(new Error("That code has expired."));
  await user.click(screen.getByRole("button", { name: "Set new password" }));
  expect((await screen.findByRole("alert")).textContent).toBe("That code has expired.");
  expect((screen.getByLabelText("6-digit code") as HTMLInputElement).value).toBe("654321");
  vi.mocked(api).mockResolvedValue({ message: "Password saved." });
  await user.click(screen.getByRole("button", { name: "Set new password" }));
  const done = await screen.findByRole("heading", { name: "Password updated" });
  expect(document.activeElement).toBe(done);
  expect(api).toHaveBeenLastCalledWith("/api/auth/reset-password", {
    method: "POST",
    body: { email: "member@example.invalid", code: "654321", newPassword: "Replacement-pass1" },
  });
  expect(screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href")).toBe("/login");
  expect(screen.queryByLabelText("New password")).toBeNull();
});
it("validates confirmation, reports wrong code and resend errors, then focuses success", async () => {
  const user = userEvent.setup();
  const { client } = mount(<ConfirmEmailForm />);
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await user.click(screen.getByRole("button", { name: "Confirm email" }));
  await screen.findByText("Enter the 6-digit code from your email.");
  expect(api).not.toHaveBeenCalled();
  vi.mocked(api).mockRejectedValueOnce(new Error("Wait a minute."));
  await user.click(screen.getByRole("button", { name: "Send another code" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Wait a minute.");
  vi.mocked(api).mockResolvedValueOnce({ message: "Another code sent." });
  await user.click(screen.getByRole("button", { name: "Send another code" }));
  expect((await screen.findByRole("status")).textContent).toBe("Another code sent.");
  vi.mocked(api).mockRejectedValueOnce(new Error("Wrong code."));
  await user.type(screen.getByLabelText("6-digit code"), "654321");
  await user.click(screen.getByRole("button", { name: "Confirm email" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Wrong code.");
  vi.mocked(api).mockResolvedValueOnce({ message: "Confirmed" });
  await user.click(screen.getByRole("button", { name: "Confirm email" }));
  const done = await screen.findByRole("heading", { name: "Email confirmed" });
  expect(document.activeElement).toBe(done);
  expect(api).toHaveBeenLastCalledWith("/api/customer/me/verify-email", {
    method: "POST",
    body: { code: "654321" },
  });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["member", "session"] });
});
it("the compact reminder opens its code field in place and confirms without leaving", async () => {
  const user = userEvent.setup();
  mount(
    <main>
      <EmailConfirmationReminder compact />
      <h1>Your deliveries</h1>
    </main>,
  );
  expect(screen.getByText(/member@example.invalid/)).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Confirm email" }));
  const code = screen.getByLabelText("6-digit code");
  expect(document.activeElement).toBe(code);
  expect(code.getAttribute("maxlength")).toBe("6");
  vi.mocked(api).mockResolvedValueOnce({ message: "ok", emailVerifiedAt: "2026-10-14T00:00:00Z" });
  await user.type(code, "123456");
  await user.click(screen.getByRole("button", { name: "Confirm email" }));
  expect((await screen.findByRole("status")).textContent).toBe("Email confirmed.");
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Your deliveries" }));
});
it("the reminder is absent once the email is confirmed", () => {
  member.emailVerifiedAt = "2026-10-14T00:00:00Z";
  mount(<EmailConfirmationReminder />);
  expect(screen.queryByRole("heading", { name: "Confirm your email" })).toBeNull();
});
it("already confirmed accounts do not request another code", () => {
  member.emailVerifiedAt = "2026-10-14T00:00:00Z";
  mount(<ConfirmEmailForm />);
  expect(screen.getByRole("heading", { name: "Email confirmed" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Go to Home" }).getAttribute("href")).toBe("/member");
  expect(api).not.toHaveBeenCalled();
});
