/**
 * Insights everyone sees, derived purely from appointments: how many so far,
 * compared fairly with the period before, when the salon is busiest, what
 * sells, and who comes back.
 *
 * Like the owner's stats, only days that have already happened are counted.
 * Bookings later than today are only counted as "still to come".
 */
import type { ISODate } from "./dates.ts";
import { type Period, comparisonWindow, throughDay } from "./periods.ts";
import { type Interval, OPEN, CLOSE, formatHour } from "./scheduling.ts";

/** A booking on a given date with the fields insights need. */
export interface AnalyticsSlot extends Interval {
  date: ISODate;
  client: string;
  service: string | null;
}

export interface AnalyticsSummary {
  period: Period;
  /** True while the period is still running. */
  partial: boolean;
  /** Bookings up to and including today. */
  totalBookings: number;
  /** Bookings later than today, kept out of every other figure. */
  ahead: number;
  /** Bookings in the same stretch of the period before. Null when it had none. */
  previousTotal: number | null;
  /** The date with the most bookings. Null unless one day clearly beats the rest. */
  busiestDay: { date: ISODate; bookings: number } | null;
  /** Hours with the most bookings starting in them, e.g. "4–6 PM". Null without a clear peak. */
  busiestHours: string | null;
  /** The most booked service name. Null unless some service was booked at least twice. */
  topService: { name: string; count: number } | null;
  /** Distinct clients in the range, and how many of them booked more than once. */
  clients: number;
  returningClients: number;
}

/** `slots` must cover the period and the one before it. */
export function summarize(
  slots: readonly AnalyticsSlot[],
  period: Period,
  today: ISODate,
): AnalyticsSummary {
  const through = throughDay(period, today);
  const done = slots.filter((slot) => slot.date >= period.start && slot.date <= through);
  const window = comparisonWindow(period, through);
  const clientCounts = countBy(done, (slot) => normalize(slot.client));
  const before = slots.filter((slot) => slot.date >= window.start && slot.date <= window.end).length;

  return {
    period,
    partial: through < period.end,
    totalBookings: done.length,
    ahead: slots.filter((slot) => slot.date > through && slot.date <= period.end).length,
    previousTotal: before > 0 ? before : null,
    busiestDay: busiestDay(done),
    busiestHours: busiestHours(done),
    topService: topService(done),
    clients: clientCounts.size,
    returningClients: [...clientCounts.values()].filter((count) => count > 1).length,
  };
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function countBy<T>(items: readonly T[], key: (item: T) => string | null): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

function countByStartHour(slots: readonly AnalyticsSlot[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (let hour = OPEN; hour < CLOSE; hour += 60) counts.set(hour, 0);
  for (const slot of slots) {
    const hour = Math.floor(slot.start / 60) * 60;
    counts.set(hour, (counts.get(hour) ?? 0) + 1);
  }
  return counts;
}

/**
 * "4–5 PM", "4–6 PM" for two adjacent busy hours, or "11 AM–12 PM, 1–2 PM".
 * Null when there is no clear peak: nothing booked, three or more hours tied,
 * or two hours tied at a single booking each.
 */
function busiestHours(slots: readonly AnalyticsSlot[]): string | null {
  const counts = countByStartHour(slots);
  const max = Math.max(...counts.values());
  if (max === 0) return null;
  const hours = [...counts.entries()].filter(([, count]) => count === max).map(([hour]) => hour);
  if (hours.length > 2 || (hours.length === 2 && max < 2)) return null;

  const groups: Array<[number, number]> = [];
  for (const hour of hours) {
    const last = groups[groups.length - 1];
    if (last && last[1] === hour) last[1] = hour + 60;
    else groups.push([hour, hour + 60]);
  }
  return groups.map(([from, to]) => hourRange(from, to)).join(", ");
}

function hourRange(from: number, to: number): string {
  const a = formatHour(from);
  const b = formatHour(to);
  const [aNum, aSuffix] = a.split(" ");
  const [bNum, bSuffix] = b.split(" ");
  return aSuffix === bSuffix ? `${aNum}–${bNum} ${bSuffix}` : `${a}–${b}`;
}

/** The day with the most bookings. Null unless one day clearly beats every other. */
function busiestDay(slots: readonly AnalyticsSlot[]): { date: ISODate; bookings: number } | null {
  const days = [...countBy(slots, (slot) => slot.date).entries()].sort((x, y) => y[1] - x[1]);
  if (days.length < 2 || days[0][1] === days[1][1]) return null;
  return { date: days[0][0], bookings: days[0][1] };
}

function topService(slots: readonly AnalyticsSlot[]): { name: string; count: number } | null {
  const counts = countBy(slots, (slot) => (slot.service ? normalize(slot.service) : null));
  let best: { name: string; count: number } | null = null;
  for (const [key, count] of counts) {
    if (!best || count > best.count) {
      const original = slots.find((slot) => slot.service && normalize(slot.service) === key)?.service ?? key;
      best = { name: original.trim(), count };
    }
  }
  return best && best.count >= 2 ? best : null;
}
