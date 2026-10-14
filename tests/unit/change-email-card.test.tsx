// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChangeEmailCard } from "@/features/profile/change-email-card";

afterEach(cleanup);
it("rejects the current email, normalizes a new one and clears secrets after success", async () => {
  const user = userEvent.setup();
  const onRequest = vi.fn().mockResolvedValue(true);
  render(
    <ChangeEmailCard
      currentEmail="member@example.invalid"
      disabled={false}
      onRequest={onRequest}
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  const email = screen.getByLabelText("New email");
  const password = screen.getByLabelText("Current password");
  await user.type(email, "MEMBER@example.invalid");
  await user.type(password, "Secret-pass1");
  await user.click(screen.getByRole("button", { name: "Send code" }));
  await screen.findByText("Enter an email that differs from your current one.");
  expect(onRequest).not.toHaveBeenCalled();
  expect(email.getAttribute("aria-invalid")).toBe("true");
  await user.clear(email);
  await user.type(email, "New@example.invalid");
  await user.click(screen.getByRole("button", { name: "Send code" }));
  await waitFor(() =>
    expect(onRequest).toHaveBeenCalledExactlyOnceWith({
      newEmail: "new@example.invalid",
      currentPassword: "Secret-pass1",
    }),
  );
  await waitFor(() => expect((password as HTMLInputElement).value).toBe(""));
});
it("validates a code, retains it after refusal, clears after success and cancels", async () => {
  const user = userEvent.setup();
  const onConfirm = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const onCancel = vi.fn();
  const props = {
    currentEmail: "member@example.invalid",
    pendingEmail: "new@example.invalid",
    disabled: false,
    onRequest: vi.fn(),
    onConfirm,
    onCancel,
  };
  const { rerender } = render(<ChangeEmailCard {...props} />);
  await user.click(screen.getByRole("button", { name: "Confirm new email" }));
  await screen.findByText("Enter the 6-digit code from your email.");
  expect(onConfirm).not.toHaveBeenCalled();
  const code = screen.getByLabelText("6-digit code") as HTMLInputElement;
  await user.type(code, "654321");
  await user.click(screen.getByRole("button", { name: "Confirm new email" }));
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("654321", "new@example.invalid"));
  expect(code.value).toBe("654321");
  await user.click(screen.getByRole("button", { name: "Confirm new email" }));
  await waitFor(() => expect(code.value).toBe(""));
  rerender(<ChangeEmailCard {...props} disabled />);
  await user.click(screen.getByRole("button", { name: "Use a different email" }));
  expect(onCancel).not.toHaveBeenCalled();
  rerender(<ChangeEmailCard {...props} />);
  await user.click(screen.getByRole("button", { name: "Use a different email" }));
  expect(onCancel).toHaveBeenCalledTimes(1);
});
