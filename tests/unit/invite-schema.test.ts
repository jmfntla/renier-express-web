import { expect, it } from "vitest";
import { inviteSchema, registerSchema } from "@/lib/api/contracts";
import { registrationFormSchema } from "@/features/auth/registration-values";

const formatMessage =
  "Invite codes use only letters and numbers, with at least one uppercase letter, one lowercase letter and one number.";

it.each([
  ["AbCdE1234", "Invite codes have 10 characters. You entered 9."],
  ["abcde12345", formatMessage],
  ["ZZZZZZZZZZ", formatMessage],
  ["1234567890", formatMessage],
  ["AbCdE1234!", formatMessage],
  ["AbCdE 1234", formatMessage],
  ["AbCdE123456", "Invite codes have 10 characters. You entered 11."],
  [" AbCd1 ", "Invite codes have 10 characters. You entered 5."],
])("returns one specific error for %j", (code, message) => {
  const result = inviteSchema.safeParse(code);
  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toHaveLength(1);
    expect(result.error.issues[0].message).toBe(message);
  }
});

it("accepts a trimmed mixed-case alphanumeric code", () => {
  expect(inviteSchema.parse(" AbCdE12345 ")).toBe("AbCdE12345");
});

it("shares invite validation between the form and registration request", () => {
  for (const schema of [registrationFormSchema.shape.inviteCode, registerSchema.shape.inviteCode]) {
    const result = schema.safeParse("ZZZZZZZZZZ");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe(formatMessage);
    expect(schema.safeParse(undefined).success).toBe(true);
  }
});
