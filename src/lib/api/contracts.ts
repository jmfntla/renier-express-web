import * as z from "zod";
import * as rules from "./input-rules";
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
  // Returned by GET /me but not by the login response; absent means unknown.
  emailVerifiedAt: z.string().nullish(),
  pendingEmail: z.string().nullish(),
  onboardingCompletedAt: z.string().nullish(),
  // termsState() in renier-express common/legal/terms.ts. Absent on old responses.
  currentTermsVersion: z.string().nullish(),
  termsAcceptanceRequired: z.boolean().optional(),
  termsVersionAccepted: z.string().nullish(),
  termsAcceptedAt: z.string().nullish(),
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
  .max(rules.LIMITS.email);
export const loginSchema = z
  .object({ email: emailSchema, password: z.string().min(6, "Enter your password.").max(256) })
  .strict();
export const recoverySchema = z.object({ email: emailSchema }).strict();
export const resetPasswordSchema = z
  .object({ email: emailSchema, code: rules.emailCode, newPassword: rules.strongPassword })
  .strict();
export const emailCodeSchema = z.object({ code: rules.emailCode }).strict();
export const changeEmailResult = z.object({ message: z.string(), pendingEmail: z.string() });
export const confirmEmailResult = z.object({ message: z.string(), email: z.string() });
export const verifyEmailResult = z.object({ message: z.string(), emailVerifiedAt: z.string() });
export const inviteSchema = z
  .string()
  .trim()
  .superRefine((value, context) => {
    if (value.length !== 10) {
      context.addIssue({
        code: "custom",
        message: `Invite codes have 10 characters. You entered ${value.length}.`,
      });
    } else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z\d]{10}$/.test(value)) {
      context.addIssue({
        code: "custom",
        message:
          "Invite codes use only letters and numbers, with at least one uppercase letter, one lowercase letter and one number.",
      });
    }
  });
export const registerSchema = z
  .object({
    fullName: rules.registrationName,
    email: emailSchema,
    contactNumber: rules.philippineMobile,
    password: rules.strongPassword,
    dcphIdPhotoPath: z.string().min(1).max(500).optional(),
    inviteCode: inviteSchema.optional(),
    // The terms version the member read and accepted on the review step.
    acceptedTermsVersion: z.string().min(1).max(40).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.dcphIdPhotoPath || v.inviteCode), {
    message: "Upload your DCPH ID or enter an invite code.",
    path: ["inviteCode"],
  });
export const profileInputSchema = z
  .object({
    fullName: rules.personName,
    contactNumber: rules.philippineMobile,
  })
  .strict();
export const changeEmailSchema = z
  .object({
    newEmail: emailSchema,
    currentPassword: z.string().min(1, "Enter your password.").max(256),
  })
  .strict();
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(256),
    newPassword: rules.strongPassword,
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
