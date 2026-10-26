import { AddressList } from "@/features/addresses/address-list";
import { requirePageSession } from "@/lib/server/session";
export const metadata = { title: "Saved addresses" };
export default async function Page() {
  await requirePageSession("/member/saved-addresses");
  return <AddressList />;
}
