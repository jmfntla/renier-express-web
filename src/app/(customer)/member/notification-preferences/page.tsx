import { redirect } from "next/navigation";
// Notification settings are a section of Profile now; old links land there.
export default function Page() {
  redirect("/member/profile#notifications");
}
