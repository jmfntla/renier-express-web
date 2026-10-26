import { notFound } from "next/navigation";
import { OrderDetail } from "@/features/order-detail/order-detail";
import { requirePageSession } from "@/lib/server/session";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) notFound();
  await requirePageSession(`/member/bookings/${id}`);
  return <OrderDetail id={id} />;
}
