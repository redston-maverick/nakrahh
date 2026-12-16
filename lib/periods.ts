/**
 * Weeks and months as the figures count them, and the fair comparison between
 * one and the one before.
 *
 * A period still running is compared with the same stretch of the one before:
 * Monday to Saturday against last Monday to Saturday, the 1st to the 25th
 * against last month's 1st to 25th. A comparison is only made when that
 * stretch actually has something in it: an empty stretch from before anything
 * was written down is not a "last month" to beat.
 */
import { type ISODate, addDays, addMonths, endOfMonth, startOfMonth, startOfWeek } from "./dates.ts";

export type PeriodKind = "week" | "month";

export interface Period {
  kind: PeriodKind;
  start: ISODate;
  end: ISODate;
}

/** The week (Monday to Sunday) or month that contains `date`. */
export function periodOf(kind: PeriodKind, date: ISODate): Period {
  if (kind === "week") {
    const start = startOfWeek(date);
    return { kind, start, end: addDays(start, 6) };
  }
  const start = startOfMonth(date);
  return { kind, start, end: endOfMonth(start) };
}

/** The period `steps` before (negative) or after (positive) this one. */
export function shiftPeriod(period: Period, steps: number): Period {
  return periodOf(
    period.kind,
    period.kind === "week" ? addDays(period.start, steps * 7) : addMonths(period.start, steps),
  );
}

/** The last day that has happened: today while the period runs, its end once it is over. */
export function throughDay(period: Period, today: ISODate): ISODate {
  return today < period.end ? today : period.end;
}

/** The same stretch of the period before: as many days in as `through` is. */
export function comparisonWindow(period: Period, through: ISODate): { start: ISODate; end: ISODate } {
  const before = shiftPeriod(period, -1);
  // A whole period is compared with the whole one before. Otherwise the same
  // number of days in; the 31st has no partner in a 30-day month, so it stops
  // at that month's last day.
  const end =
    through === period.end
      ? before.end
      : period.kind === "week"
        ? addDays(through, -7)
        : addMonths(through, -1);
  return { start: before.start, end };
}

/**
 * "vs last week" for a finished week, "vs this time last week" for one still
 * running, so nobody reads a half-month against a whole one.
 */
export function comparisonLabel(kind: PeriodKind, partial: boolean): string {
  const unit = kind === "week" ? "week" : "month";
  return partial ? `vs this time last ${unit}` : `vs last ${unit}`;
}
