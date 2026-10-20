import { ProfilePage } from "@/features/profile/profile-page";
import { requirePageSession } from "@/lib/server/session";
export const metadata = { title: "Profile" };
export default async function Page() {
  await requirePageSession("/member/profile", true);
  return <ProfilePage />;
}
