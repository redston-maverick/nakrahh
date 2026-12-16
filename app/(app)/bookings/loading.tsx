import { BookingsSkeleton } from "@/components/bookings/BookingsSkeleton";

/** Shown by Next.js while the bookings page is being prepared. Identical to the screen's own skeleton. */
export default function BookingsLoading() {
  return <BookingsSkeleton />;
}
