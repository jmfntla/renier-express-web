import { expect, it } from "vitest";
import { profileSchema } from "@/lib/api/contracts";
const profile = {
  id: "member",
  fullName: "Test",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01",
};
it.each([
  "javascript:alert(1)",
  "http://example.invalid/photo",
  "https://user:pass@example.invalid/photo",
  "/private/avatar",
])("rejects unsafe avatar URL %s without losing the profile", (avatarUrl) => {
  expect(profileSchema.parse({ ...profile, avatarUrl }).avatarUrl).toBeUndefined();
});
it("preserves signed HTTPS avatar and strips its private path", () => {
  const result = profileSchema.parse({
    ...profile,
    avatarUrl: "https://media.example.invalid/photo?signature=abc",
    avatarPath: "private/path",
  });
  expect(result.avatarUrl).toContain("signature=abc");
  expect(result).not.toHaveProperty("avatarPath");
});
