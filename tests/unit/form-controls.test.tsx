// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Field, PasswordField, FormMessage } from "@/components/ui/form-controls";

afterEach(cleanup);
it("connects labels, hints and errors without leaving a stale description", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Field id="name" label="Full name" hint="Your registered name" />);
  const field = screen.getByRole("textbox", { name: "Full name" });
  expect(field.getAttribute("aria-describedby")).toBe("name-hint");
  await user.tab();
  expect(document.activeElement).toBe(field);
  await user.type(field, "Jose");
  rerender(
    <Field id="name" label="Full name" hint="Your registered name" error="Enter your name" />,
  );
  expect(field.getAttribute("aria-invalid")).toBe("true");
  // The hint stays part of the description next to the error.
  expect(field.getAttribute("aria-describedby")).toBe("name-hint name-error");
  expect(document.getElementById("name-error")?.textContent).toBe("Enter your name");
  rerender(<Field id="name" label="Full name" />);
  expect(field.getAttribute("aria-invalid")).toBe("false");
  expect(field.hasAttribute("aria-describedby")).toBe(false);
});
it("toggles password visibility by keyboard while retaining the value and error", async () => {
  const user = userEvent.setup();
  render(<PasswordField id="secret" label="New password" error="Use a stronger password" />);
  const field = screen.getByLabelText("New password") as HTMLInputElement;
  await user.type(field, "Secret-pass1");
  await user.tab();
  const toggle = screen.getByRole("button", { name: "Show new password" });
  expect(document.activeElement).toBe(toggle);
  expect(toggle.getAttribute("type")).toBe("button");
  await user.keyboard(" ");
  expect(field.type).toBe("text");
  // The toggle's text and accessible name switch together.
  expect(toggle.textContent).toBe("Hide");
  expect(toggle.getAttribute("aria-label")).toBe("Hide new password");
  expect(toggle.hasAttribute("aria-pressed")).toBe(false);
  expect(field.value).toBe("Secret-pass1");
  expect(field.getAttribute("aria-describedby")).toBe("secret-error");
  await user.keyboard("{Enter}");
  expect(field.type).toBe("password");
  expect(toggle.getAttribute("aria-label")).toBe("Show new password");
  expect(screen.queryByText("Secret-pass1")).toBeNull();
});
it("marks required fields with a hidden star and says (optional) in the name", () => {
  render(
    <>
      <Field id="a" label="Recipient name" markRequired />
      <Field id="b" label="Notes" optional />
    </>,
  );
  const required = screen.getByRole("textbox", { name: "Recipient name" });
  expect(required.getAttribute("aria-required")).toBe("true");
  expect(screen.getByRole("textbox", { name: "Notes (optional)" })).toBeTruthy();
});
it("announces success as status and failure as alert", () => {
  const { rerender } = render(<FormMessage>Could not save</FormMessage>);
  expect(screen.getByRole("alert").textContent).toBe("Could not save");
  rerender(<FormMessage success>Saved</FormMessage>);
  expect(screen.getByRole("status").textContent).toBe("Saved");
  expect(screen.queryByRole("alert")).toBeNull();
});
