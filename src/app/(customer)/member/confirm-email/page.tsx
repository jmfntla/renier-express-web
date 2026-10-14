import { requirePageSession } from "@/lib/server/session";
import { ConfirmEmailForm } from "@/features/profile/email-confirmation";
export const metadata = { title: "Confirm your email" };
export default async function ConfirmEmailPage() {
  await requirePageSession("/member/confirm-email", true);
  return <ConfirmEmailForm />;
}
