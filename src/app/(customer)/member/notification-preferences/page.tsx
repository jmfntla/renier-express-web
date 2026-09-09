import { requirePageSession } from "@/lib/server/session";
import { NotificationPreferences } from "@/features/notifications/notification-preferences";
export default async function Page() {
  await requirePageSession("/member/notification-preferences");
  return <NotificationPreferences />;
}
