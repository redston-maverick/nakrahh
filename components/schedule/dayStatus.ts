import type { Slot } from "@/lib/scheduling";
import {
  formatDuration,
  isDayFullyBooked,
  isEveningFullyBooked,
  isFullyBooked,
  periodAvailability,
} from "@/lib/scheduling";

export interface DayStatus {
  /** "3 booked", or "No bookings" for past days. Empty for an open future day: the detail says it all. */
  count: string;
  /** "Weekly off", "Fully booked", "Day full", "Evening full" or "4.5 hr free". Empty for past days. */
  detail: string;
  /** True when at least one period can take no more bookings. */
  full: boolean;
  /** True on a weekly off day: the salon is closed. */
  closed: boolean;
}

/** One line of status for a day. Past days only say what happened; availability is meaningless there. */
export function dayStatus(slots: readonly Slot[], past = false, closed = false): DayStatus {
  if (past) return { count: slots.length === 0 ? "No bookings" : `${slots.length} booked`, detail: "", full: false, closed: false };
  const count = slots.length === 0 ? "" : `${slots.length} booked`;
  if (closed) return { count, detail: "Weekly off", full: false, closed: true };
  if (isFullyBooked(slots)) return { count, detail: "Fully booked", full: true, closed: false };
  if (isDayFullyBooked(slots)) return { count, detail: "Day full", full: true, closed: false };
  if (isEveningFullyBooked(slots)) return { count, detail: "Evening full", full: true, closed: false };
  const free = periodAvailability(slots, "day").freeMinutes + periodAvailability(slots, "evening").freeMinutes;
  return { count, detail: `${formatDuration(free)} free`, full: false, closed: false };
}
