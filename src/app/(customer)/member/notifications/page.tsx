import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/server/session";
export default async function Page() {
  await requirePageSession("/member/notifications", false);
  redirect("/member?notifications=open");
}
