import { redirect } from "next/navigation";
import { memberDestination } from "@/lib/api/contracts";
import { optionalPageSession } from "@/lib/server/session";

// One hop: a signed-in member goes to their page, a visitor to Sign in.
export default async function HomePage() {
  const session = await optionalPageSession();
  redirect(session ? memberDestination(session.profile) : "/login");
}
