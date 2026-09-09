import { requirePageSession } from "@/lib/server/session";
import { SavedAddresses } from "@/features/addresses/saved-addresses";
export default async function Page() {
  await requirePageSession("/member/saved-addresses");
  return <SavedAddresses />;
}
