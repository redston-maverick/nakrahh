/**
 * The owner's week or month in numbers: what came in, day by day, who did the
 * work, who keeps coming back, and how often two clients were seen at once.
 *
 * Everything here is pure: give it bookings, a month and today's date, get the
 * figures back.
 *
 * Only days that have already happened count. A booking later than today has
 * not been paid for, so it is kept aside as "booked ahead" and left out of every
 * figure. Cancelled bookings never earn and never occupy time; they are only
 * counted so the month's record is honest.
 */
import type { Appointment } from "./appointments.ts";
import type { ISODate } from "./dates.ts";
import { type Period, comparisonWindow, throughDay } from "./periods.ts";
import { endOf, overlaps } from "./scheduling.ts";

export interface DayTotal {
  date: ISODate;
  bookings: number;
  earnings: number;
}

export interface PersonTotal {
  /** The user id the booking was marked with. */
  id: string;
  handle: string;
  bookings: number;
  earnings: number;
}

export interface RegularClient {
  /** The client's name as it was most recently written down. */
  name: string;
  visits: number;
  earnings: number;
  lastVisit: ISODate;
}

export interface PeriodStats {
  /** The week or month these figures describe. */
  period: Period;
  /** The last day counted: today, or the end of the period once it has passed. */
  through: ISODate;
  /** True while the period is still running, so the figures are only part of it. */
  partial: boolean;
  /** How many bookings fall after today, kept out of everything above. */
  ahead: number;
  earnings: number;
  bookings: number;
  /**
   * The same stretch of the period before, for comparison. Each figure is null
   * when that stretch had none of it: no bookings, or no money written down.
   */
  previous: { earnings: number | null; bookings: number | null };
  cancelled: number;
  /** Earnings divided by the bookings that carried a cost. Null when none did. */
  averageInr: number | null;
  /** Days with at least one live booking, most recent first. */
  days: DayTotal[];
  /** The day that earned most. Null unless one day clearly beats the rest. */
  bestDay: DayTotal | null;
  /** Pairs of live bookings that covered some of the same minutes. */
  doubleBookings: number;
  /** Clients who came more than once in the period, most visits first. */
  regulars: RegularClient[];
  /** Distinct clients in the period. */
  clients: number;
  /** Who did the work, most bookings first. Only people who were recorded appear. */
  people: PersonTotal[];
  /** Live bookings with nobody recorded as having done them. */
  withoutPerson: number;
}

function between(list: readonly Appointment[], start: ISODate, end: ISODate): Appointment[] {
  return list.filter((a) => a.date >= start && a.date <= end);
}

const live = (a: Appointment) => a.cancelledAt === null;
const earned = (a: Appointment) => (a.cancelledAt === null ? (a.amountInr ?? 0) : 0);
const sum = (list: readonly Appointment[]) =>
  list.reduce((total, a) => total + earned(a), 0);

function normalize(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Days that saw a booking, most recent first. */
function byDay(list: readonly Appointment[]): DayTotal[] {
  const totals = new Map<ISODate, DayTotal>();
  for (const a of list) {
    const day = totals.get(a.date) ?? { date: a.date, bookings: 0, earnings: 0 };
    day.bookings += 1;
    day.earnings += earned(a);
    totals.set(a.date, day);
  }
  return [...totals.values()].sort((x, y) => (x.date < y.date ? 1 : -1));
}

/** The day that earned most. Null unless one day clearly beats every other. */
function bestDay(days: readonly DayTotal[]): DayTotal | null {
  const earning = days.filter((day) => day.earnings > 0).sort((x, y) => y.earnings - x.earnings);
  if (earning.length < 2 || earning[0].earnings === earning[1].earnings) return null;
  return earning[0];
}

/**
 * How many pairs of bookings shared minutes. The salon takes two clients at
 * once, so a busy afternoon shows up here rather than as a longer day.
 */
function counted(list: readonly Appointment[]): number {
  const byDate = new Map<ISODate, Appointment[]>();
  for (const a of list) byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);

  let pairs = 0;
  for (const bookings of byDate.values()) {
    for (let i = 0; i < bookings.length; i += 1) {
      for (let j = i + 1; j < bookings.length; j += 1) {
        const a = bookings[i];
        const b = bookings[j];
        if (
          overlaps(
            { start: a.start, end: endOf(a.start, a.durationMinutes) },
            { start: b.start, end: endOf(b.start, b.durationMinutes) },
          )
        ) {
          pairs += 1;
        }
      }
    }
  }
  return pairs;
}

function regulars(list: readonly Appointment[]): RegularClient[] {
  const byClient = new Map<string, RegularClient>();
  for (const a of [...list].sort((x, y) => (x.date < y.date ? -1 : 1))) {
    const key = normalize(a.clientName);
    if (key === "") continue;
    const client = byClient.get(key) ?? {
      name: a.clientName.trim(),
      visits: 0,
      earnings: 0,
      lastVisit: a.date,
    };
    client.name = a.clientName.trim(); // Keep the most recent spelling.
    client.visits += 1;
    client.earnings += earned(a);
    client.lastVisit = a.date;
    byClient.set(key, client);
  }
  return [...byClient.values()]
    .filter((client) => client.visits > 1)
    .sort((x, y) => y.visits - x.visits || y.earnings - x.earnings || x.name.localeCompare(y.name));
}

function people(list: readonly Appointment[]): PersonTotal[] {
  const byPerson = new Map<string, PersonTotal>();
  for (const a of list) {
    if (!a.servedBy) continue;
    const person = byPerson.get(a.servedBy) ?? {
      id: a.servedBy,
      handle: a.servedByHandle ?? "",
      bookings: 0,
      earnings: 0,
    };
    if (a.servedByHandle) person.handle = a.servedByHandle;
    person.bookings += 1;
    person.earnings += earned(a);
    byPerson.set(a.servedBy, person);
  }
  return [...byPerson.values()].sort(
    (x, y) => y.bookings - x.bookings || y.earnings - x.earnings || x.handle.localeCompare(y.handle),
  );
}

/**
 * `all` must cover the period asked for and the one before it; anything else in
 * the list is ignored. Nothing later than `today` counts towards any figure.
 */
export function periodStats(
  all: readonly Appointment[],
  period: Period,
  today: ISODate,
): PeriodStats {
  const through = throughDay(period, today);
  const inPeriod = between(all, period.start, period.end);
  const window = comparisonWindow(period, through);
  const previous = between(all, window.start, window.end).filter(live);
  const later = inPeriod.filter((a) => live(a) && a.date > through);
  const booked = inPeriod.filter((a) => live(a) && a.date <= through);
  const withAmount = booked.filter((a) => a.amountInr !== null);
  const earnings = sum(booked);
  const days = byDay(booked);

  return {
    period,
    through,
    partial: through < period.end,
    ahead: later.length,
    earnings,
    bookings: booked.length,
    previous: {
      earnings: previous.some((a) => a.amountInr !== null) ? sum(previous) : null,
      bookings: previous.length > 0 ? previous.length : null,
    },
    // One rule throughout: only days that have already happened are counted.
    cancelled: inPeriod.filter((a) => !live(a) && a.date <= through).length,
    averageInr: withAmount.length === 0 ? null : Math.round(earnings / withAmount.length),
    days,
    bestDay: bestDay(days),
    doubleBookings: counted(booked),
    regulars: regulars(booked),
    clients: new Set(booked.map((a) => normalize(a.clientName))).size,
    people: people(booked),
    withoutPerson: booked.filter((a) => !a.servedBy).length,
  };
}
