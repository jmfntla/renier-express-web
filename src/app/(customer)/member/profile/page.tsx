import { ProfileSettings } from "@/features/profile/profile-settings";
import { requirePageSession } from "@/lib/server/session";
import { queryV1Enabled } from "@/lib/server/env";
export default async function Page() {
  await requirePageSession("/member/profile", true);
  return <ProfileSettings queryV1={queryV1Enabled()} />;
}
