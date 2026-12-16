/**
 * Calendar dates as "YYYY-MM-DD" strings in the salon's local time.
 * Only this module builds Date objects, and always from local components,
 * so a date never shifts by a day when it crosses a timezone.
 */

export type ISODate = string;

const LOCALE = "en-GB";

export function toISO(date: Date): ISODate {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function fromISO(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isISODate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  return toISO(fromISO(text)) === text;
}

export function todayISO(): ISODate {
  return toISO(new Date());
}

export function addDays(iso: ISODate, days: number): ISODate {
  const date = fromISO(iso);
  date.setDate(date.getDate() + days);
  return toISO(date);
}

export function addMonths(iso: ISODate, months: number): ISODate {
  const date = fromISO(iso);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toISO(date);
}

/** Days from `start` to `end`, both included. */
export function daysBetween(start: ISODate, end: ISODate): number {
  const ms = fromISO(end).getTime() - fromISO(start).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** Monday of the week containing `iso`. */
export function startOfWeek(iso: ISODate): ISODate {
  const date = fromISO(iso);
  const offset = (date.getDay() + 6) % 7; // Monday = 0
  return addDays(iso, -offset);
}

export function weekDays(iso: ISODate): ISODate[] {
  const monday = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function startOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: ISODate): ISODate {
  const date = fromISO(iso);
  return toISO(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

export function isSameMonth(a: ISODate, b: ISODate): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/**
 * Every date shown on a month calendar: whole weeks from the Monday on or
 * before the 1st to the Sunday on or after the last day.
 */
export function monthGrid(iso: ISODate): ISODate[] {
  const first = startOfWeek(startOfMonth(iso));
  const last = addDays(startOfWeek(endOfMonth(iso)), 6);
  const days: ISODate[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}

export function inRange(iso: ISODate, start: ISODate, end: ISODate): boolean {
  return iso >= start && iso <= end;
}

// ---- Display ---------------------------------------------------------------

function format(iso: ISODate, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE, options).format(fromISO(iso));
}

/** "Saturday 13 September" */
export function formatLong(iso: ISODate): string {
  return format(iso, { weekday: "long", day: "numeric", month: "long" });
}

/** "Sunday 13 September 2026" */
export function formatFull(iso: ISODate): string {
  return format(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(",", "");
}

/** "Sat" */
export function formatWeekday(iso: ISODate): string {
  return format(iso, { weekday: "short" });
}

/** "13 Sep" */
export function formatShort(iso: ISODate): string {
  return format(iso, { day: "numeric", month: "short" });
}

/** "September 2026" */
export function formatMonthYear(iso: ISODate): string {
  return format(iso, { month: "long", year: "numeric" });
}

/** "8 – 14 September" or "28 Sep – 4 Oct" */
export function formatWeekRange(iso: ISODate): string {
  const days = weekDays(iso);
  const first = days[0];
  const last = days[6];
  if (isSameMonth(first, last)) {
    return `${fromISO(first).getDate()} – ${format(last, { day: "numeric", month: "long" })}`;
  }
  return `${formatShort(first)} – ${formatShort(last)}`;
}

export function dayOfMonth(iso: ISODate): number {
  return Number(iso.slice(8, 10));
}
