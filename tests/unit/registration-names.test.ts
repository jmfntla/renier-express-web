import { expect, it } from "vitest";
import { joinRegistrationName, registrationNames, registrationName } from "@/lib/api/input-rules";

it("trims both name parts and joins them with one space", () => {
  const names = registrationNames.parse({ firstName: " Juan ", lastName: " Dela Cruz " });
  expect(joinRegistrationName(names.firstName, names.lastName)).toBe("Juan Dela Cruz");
  expect(joinRegistrationName(" Juan ", " Dela Cruz ")).toBe("Juan Dela Cruz");
  expect(registrationName.parse(joinRegistrationName(names.firstName, names.lastName))).toBe(
    "Juan Dela Cruz",
  );
});

it.each([
  ["", "Cruz", "firstName", "Enter your first name."],
  ["Juan", "  ", "lastName", "Enter your last name."],
  ["Juan2", "Cruz", "firstName", "Use letters, spaces, apostrophes or hyphens."],
  ["Juan", "Cruz2", "lastName", "Use letters, spaces, apostrophes or hyphens."],
])("validates name parts %j %j", (firstName, lastName, field, message) => {
  const result = registrationNames.safeParse({ firstName, lastName });
  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toEqual([expect.objectContaining({ path: [field], message })]);
  }
});

it("accepts apostrophes, hyphens and single-letter parts", () => {
  for (const names of [
    { firstName: "Anne-Marie", lastName: "O'Brien" },
    { firstName: "J", lastName: "C" },
  ]) {
    expect(registrationNames.safeParse(names).success).toBe(true);
    expect(
      registrationName.safeParse(joinRegistrationName(names.firstName, names.lastName)).success,
    ).toBe(true);
  }
});

it("accepts 100 combined characters and puts the 101-character error on Last name", () => {
  const firstName = "A".repeat(49);
  expect(registrationNames.safeParse({ firstName, lastName: "B".repeat(50) }).success).toBe(true);
  const result = registrationNames.safeParse({ firstName, lastName: "B".repeat(51) });
  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues).toEqual([
      expect.objectContaining({
        path: ["lastName"],
        message: "First and last name together must be 100 characters or fewer.",
      }),
    ]);
  }
});
