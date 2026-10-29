import type { z } from "zod";
import { registerSchema } from "@/lib/api/contracts";
import { registrationNames } from "@/lib/api/input-rules";

export const registrationFormSchema = registrationNames.safeExtend({
  email: registerSchema.shape.email,
  contactNumber: registerSchema.shape.contactNumber,
  password: registerSchema.shape.password,
  inviteCode: registerSchema.shape.inviteCode,
  dcphIdPhotoPath: registerSchema.shape.dcphIdPhotoPath,
});

export type RegistrationValues = z.infer<typeof registrationFormSchema>;
