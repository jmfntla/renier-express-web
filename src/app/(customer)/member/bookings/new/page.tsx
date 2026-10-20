import { BookingForm } from "@/features/booking/booking-form";
import { requirePageSession } from "@/lib/server/session";
import { intradayEnabled } from "@/lib/server/env";

export const metadata = { title: "Book a delivery" };

export default async function NewBookingPage() {
  await requirePageSession("/member/bookings/new");
  return <BookingForm intradayEnabled={intradayEnabled()} />;
}
