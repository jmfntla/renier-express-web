import { ProfileSettings } from "@/features/profile/profile-settings";
import { requirePageSession } from "@/lib/server/session";
export default async function Page() {
  await requirePageSession("/member/profile", true);
  return <ProfileSettings />;
}
