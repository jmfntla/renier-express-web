// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RegistrationForm } from "@/features/auth/registration-form";

afterEach(cleanup);

it("labels the initial registration action Continue", () => {
  render(<RegistrationForm initialCode="" />);
  const button = screen.getByRole("button", { name: "Continue" });
  expect(button.getAttribute("type")).toBe("submit");
  expect(button.hasAttribute("disabled")).toBe(false);
  expect(screen.queryByRole("button", { name: "Create account" })).toBeNull();
});
