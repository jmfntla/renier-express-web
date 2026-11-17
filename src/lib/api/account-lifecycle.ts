import * as z from "zod";

// renier-express account-deletion.controller.ts requesterView().
export const deletionRequest = z.object({
  id: z.string(),
  status: z.enum(["pending", "approved", "rejected", "cancelled"]),
  reason: z.string().nullish(),
  requestedAt: z.string(),
  decidedAt: z.string().nullish(),
  decisionNote: z.string().nullish(),
});
export type DeletionRequest = z.infer<typeof deletionRequest>;

// CreateDeletionRequestDto. REJECTION_REASON_MAX_LENGTH is 500.
export const deletionRequestInput = z
  .object({
    currentPassword: z.string().min(1, "Enter your password.").max(256),
    reason: z.string().trim().max(500, "Use 500 characters or fewer.").optional(),
  })
  .strict();

// AcceptTermsDto. A stale version gets 409 terms_version_outdated.
export const acceptTermsInput = z.object({ version: z.string().min(1).max(40) }).strict();

// GET /me/export (data-export.service.ts) returns the member's records as one
// JSON document for them to keep; the website saves it as a file unchanged.
export const dataExport = z.record(z.string(), z.unknown());
