import { notFound } from "next/navigation";
import { AddressFormPage } from "@/features/addresses/address-form";
import { requirePageSession } from "@/lib/server/session";
export const metadata = { title: "Edit an address" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) notFound();
  await requirePageSession(`/member/saved-addresses/${id}/edit`);
  return <AddressFormPage tab="pickup" id={id} />;
}
