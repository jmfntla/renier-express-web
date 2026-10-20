import { AddressFormPage } from "@/features/addresses/address-form";
import { tabOf } from "@/features/addresses/address-notice";
import { requirePageSession } from "@/lib/server/session";
export const metadata = { title: "Add an address" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const { type } = await searchParams;
  const tab = tabOf(typeof type === "string" ? type : undefined);
  await requirePageSession(`/member/saved-addresses/new?type=${tab}`);
  return <AddressFormPage tab={tab} />;
}
