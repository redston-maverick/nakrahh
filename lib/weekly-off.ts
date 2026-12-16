/**
 * Off days: single dates the salon is closed, each set by hand. Nothing repeats.
 * Bookings are still allowed on one; the app only warns. Only today and later
 * show as off: a past day just lists what happened.
 */
import type { ISODate } from "./dates.ts";

export const OFF_DAYS_TABLE = "off_days";

export function isClosed(date: ISODate, today: ISODate, offDates: readonly ISODate[]): boolean {
  return date >= today && offDates.includes(date);
}
