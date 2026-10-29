// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api, ClientError } from "@/lib/api/client";
import { RegistrationForm } from "@/features/auth/registration-form";

vi.mock("@/lib/browser/media", () => ({ useMediaQuery: () => false }));

const guard = vi.hoisted(() => vi.fn(() => (action?: () => void) => action?.()));
vi.mock("@/components/layout/unsaved-changes", () => ({
  useUnsavedChanges: guard,
  useConfirmNavigation: () => (action: () => void) => action(),
}));

vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  api: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.mocked(api).mockReset();
});

it("labels the initial registration action Continue", () => {
  render(<RegistrationForm initialCode="" />);
  const button = screen.getByRole("button", { name: "Continue" });
  expect(button.getAttribute("type")).toBe("submit");
  expect(button.hasAttribute("disabled")).toBe(false);
  expect(screen.queryByRole("button", { name: "Create account" })).toBeNull();
});

it("registration guards changed names and restores its clean baseline", () => {
  render(<RegistrationForm initialCode="" />);
  expect(guard).toHaveBeenLastCalledWith(false, { title: "Leave registration?" });
  const first = screen.getByLabelText(/^First name/);
  fireEvent.change(first, { target: { value: "Test" } });
  expect(guard).toHaveBeenLastCalledWith(true, { title: "Leave registration?" });
  fireEvent.change(first, { target: { value: "" } });
  expect(guard).toHaveBeenLastCalledWith(false, { title: "Leave registration?" });
});

async function reviewRegistration() {
  render(<RegistrationForm initialCode="Abcdef1234" />);
  for (const [label, value] of [
    [/^First name/, "Test"],
    [/^Last name/, "Member"],
    [/^Mobile number/, "09123456789"],
    [/^Email/, "member@example.invalid"],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Choose a password" });
  for (const label of [/^Password/, /^Confirm password/]) {
    fireEvent.change(screen.getByLabelText(label, { selector: "input" }), {
      target: { value: "Testing123!" },
    });
  }
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Verify your membership" });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Check your details" });
  fireEvent.click(screen.getByRole("checkbox"));
}

it.each(["lost", "unreadable", "invalid-destination"])(
  "a sent registration with %s result stays clean for the Sign in recovery path",
  async (outcome) => {
    vi.mocked(api).mockResolvedValueOnce({ valid: true, message: "Valid" });
    if (outcome === "invalid-destination")
      vi.mocked(api).mockResolvedValueOnce({ destination: "https://example.invalid" });
    else
      vi.mocked(api).mockRejectedValueOnce(
        new ClientError("Unconfirmed", outcome === "lost" ? 0 : 502),
      );
    await reviewRegistration();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await screen.findByRole("heading", { name: "We couldn't confirm your registration" });
    expect(guard).toHaveBeenLastCalledWith(false, { title: "Leave registration?" });
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(
      vi.mocked(api).mock.calls.filter(([path]) => path === "/api/auth/register"),
    ).toHaveLength(1);
  },
);

it("a rejected registration remains editable and guarded", async () => {
  vi.mocked(api).mockResolvedValueOnce({ valid: true, message: "Valid" });
  vi.mocked(api).mockRejectedValueOnce(new ClientError("Check your details.", 400));
  await reviewRegistration();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByRole("alert");
  await waitFor(() =>
    expect(guard).toHaveBeenLastCalledWith(true, { title: "Leave registration?" }),
  );
  expect(screen.getByRole("button", { name: "Create account" }).hasAttribute("disabled")).toBe(
    false,
  );
});

it("registration stops guarding while the account request is pending", async () => {
  let finish!: (value: { destination: string }) => void;
  vi.mocked(api).mockResolvedValueOnce({ valid: true, message: "Valid" });
  vi.mocked(api).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await reviewRegistration();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await waitFor(() =>
    expect(guard).toHaveBeenLastCalledWith(false, { title: "Leave registration?" }),
  );
  expect(screen.getByRole("button", { name: "Creating account…" }).hasAttribute("disabled")).toBe(
    true,
  );
  finish({ destination: "https://example.invalid" });
  await screen.findByRole("heading", { name: "We couldn't confirm your registration" });
});
