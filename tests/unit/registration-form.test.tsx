// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RegistrationForm } from "@/features/auth/registration-form";

const guard = vi.hoisted(() => vi.fn(() => (action?: () => void) => action?.()));
vi.mock("@/components/layout/unsaved-changes", () => ({
  useUnsavedChanges: guard,
  useConfirmNavigation: () => (action: () => void) => action(),
}));

afterEach(cleanup);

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
