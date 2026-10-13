import { OrdersList } from "@/features/bookings/orders-list";
import { requirePageSession } from "@/lib/server/session";
export default async function Page() {
  await requirePageSession("/member/orders", false);
  return <OrdersList />;
}
