import { AccountDeletion } from "@/features/profile/account-deletion";
import { requirePageSession } from "@/lib/server/session";
export const metadata = { title: "Delete account" };
// Pending members can ask too (mobile app.dart sharedAuthenticatedRoutes).
export default async function Page() {
  await requirePageSession("/member/delete-account", true);
  return <AccountDeletion />;
}
