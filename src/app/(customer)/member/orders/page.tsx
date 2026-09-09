import { OrdersList } from "@/features/bookings/orders-list";
import { requirePageSession } from "@/lib/server/session";
import { queryV1Enabled } from "@/lib/server/env";
export default async function Page() {
  await requirePageSession("/member/orders", false);
  return <OrdersList queryV1={queryV1Enabled()} />;
}
