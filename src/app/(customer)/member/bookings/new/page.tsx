import { ScheduledBooking } from "@/features/bookings/scheduled-booking";
import { requirePageSession } from "@/lib/server/session";
import { intradayEnabled } from "@/lib/server/env";
export default async function NewBookingPage() {
  await requirePageSession("/member/bookings/new");
  return <ScheduledBooking intradayEnabled={intradayEnabled()} />;
}
