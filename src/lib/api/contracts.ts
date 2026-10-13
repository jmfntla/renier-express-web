import { z } from "zod";
import { signedMediaUrl } from "./order-evidence";

export const profileSchema = z.object({
  id: z.string().min(1),
  fullName: z.string(),
  email: z.string(),
  contactNumber: z.string(),
  role: z.enum(["member", "admin", "rider"]),
  registrationStatus: z.enum(["pending", "approved", "rejected"]),
  isActive: z.boolean(),
  createdAt: z.string(),
  rejectionReason: z.string().nullish(),
  avatarUrl: signedMediaUrl,
}); // z.object strips every unlisted field, including hashes and ID photo paths.
export type MemberProfile = z.infer<typeof profileSchema>;
export const authResultSchema = z.object({
  accessToken: z.string().min(1).max(3500),
  expiresAt: z.number().positive(),
  profile: profileSchema,
});
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(254);
export const loginSchema = z
  .object({ email: emailSchema, password: z.string().min(6, "Enter your password.").max(256) })
  .strict();
export const recoverySchema = z.object({ email: emailSchema }).strict();
export const inviteSchema = z
  .string()
  .trim()
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d]{10}$/, "Enter the 10-character invite code.");
export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[A-Za-z]+(?:[ '-][A-Za-z]+)*$/, "Use letters, spaces, apostrophes or hyphens."),
    email: emailSchema,
    contactNumber: z
      .string()
      .transform((v) => v.trim().replace(/[\s-]/g, "").replace(/^\+63/, "0"))
      .pipe(z.string().regex(/^09\d{9}$/, "Enter a Philippine mobile number.")),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(256)
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/,
        "Include uppercase, lowercase, a number and a symbol.",
      ),
    dcphIdPhotoPath: z.string().min(1).max(500).optional(),
    inviteCode: inviteSchema.optional(),
  })
  .strict()
  .refine((v) => Boolean(v.dcphIdPhotoPath || v.inviteCode), {
    message: "Upload your DCPH ID or enter an invite code.",
    path: ["inviteCode"],
  });
export const profileInputSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    contactNumber: z.string().trim().min(7).max(20),
  })
  .strict();
export const changeEmailSchema = z
  .object({ newEmail: emailSchema, currentPassword: z.string().min(1).max(256) })
  .strict();
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(256),
    newPassword: z.string().min(6, "Use at least 6 characters.").max(256),
  })
  .strict()
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: "Choose a different password.",
    path: ["newPassword"],
  });
export const passwordResultSchema = z.object({
  message: z.string(),
  accessToken: z.string().min(1).max(3500),
  expiresAt: z.number().positive(),
});

export function memberDestination(profile: MemberProfile, returnTo = "/member") {
  if (!profile.isActive) return "/account-status/suspended";
  if (profile.registrationStatus === "rejected") return "/account-status/rejected";
  if (profile.registrationStatus === "pending") return "/member";
  return safeReturnTo(returnTo);
}
export function safeReturnTo(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\/member(?:\/|\?|$)/.test(value) ||
    /[\\\r\n]/.test(value) ||
    /%2f|%5c|%0[ad]/i.test(value)
  )
    return "/member";
  const url = new URL(value, "https://local.invalid");
  return url.origin === "https://local.invalid" &&
    (url.pathname === "/member" || url.pathname.startsWith("/member/"))
    ? url.pathname + url.search
    : "/member";
}
