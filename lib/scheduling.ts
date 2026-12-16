/**
 * Every scheduling rule for the salon lives here and nowhere else.
 *
 * Times of day are plain integers: minutes since midnight in salon time.
 * Intervals are half-open, [start, end). This module knows nothing about
 * calendar dates, React or Supabase, so it runs anywhere and is easy to test.
 */

export const OPEN = 11 * 60; // 11:00 AM
export const DAY_END = 16 * 60; // 4:00 PM — Day period ends, Evening begins
export const CLOSE = 20 * 60; // 8:00 PM
/** An overtime booking may run past closing, but must end by midnight. */
export const OVERTIME_CLOSE = 24 * 60;
export const STEP = 15; // appointments start on the quarter hour

/**
 * How many live bookings may cover the same minute. Two clients can be seen at
 * once; a third cannot. The database enforces the same number independently.
 */
export const CAPACITY = 2;

/** How far ahead the salon takes bookings: seven weeks. */
export const HORIZON_DAYS = 49;

export const DURATIONS = [30, 60, 90, 120] as const;
export type Duration = (typeof DURATIONS)[number];
export const MIN_DURATION: Duration = 30;

export interface Interval {
  start: number;
  end: number;
}

/** A booked interval with the id of the appointment that owns it. */
export interface Slot extends Interval {
  id: string;
}

export type Period = "day" | "evening";

export const PERIODS: Record<Period, Interval> = {
  day: { start: OPEN, end: DAY_END },
  evening: { start: DAY_END, end: CLOSE },
};

export const OPENING: Interval = { start: OPEN, end: CLOSE };
/** Opening hours plus the overtime tail. Only used when the user explicitly asks for overtime. */
export const OPENING_WITH_OVERTIME: Interval = { start: OPEN, end: OVERTIME_CLOSE };

export interface StartOptions {
  /** Allow the appointment to end after closing (by midnight). */
  overtime?: boolean;
  /**
   * Allow the appointment to share its time with one already booked. Off by
   * default, so nothing suggests a busy time unless the user asks for it.
   */
  alongside?: boolean;
}

export function isDuration(value: number): value is Duration {
  return (DURATIONS as readonly number[]).includes(value);
}

export function endOf(start: number, duration: number): number {
  return start + duration;
}

export function length(interval: Interval): number {
  return interval.end - interval.start;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** How many minutes two intervals share. */
export function overlapMinutes(a: Interval, b: Interval): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/**
 * The most bookings covering any single minute of `interval`. Concurrency only
 * changes where a booking starts, so those are the only points worth counting.
 */
export function peakOverlap(booked: readonly Interval[], interval: Interval): number {
  const touching = booked.filter((slot) => overlaps(slot, interval));
  let peak = 0;
  for (const edge of touching) {
    const at = Math.max(edge.start, interval.start);
    const covering = touching.filter((slot) => slot.start <= at && at < slot.end).length;
    if (covering > peak) peak = covering;
  }
  return peak;
}

/** Does an appointment starting at `start` for `duration` sit fully inside `free`? */
export function fitsWithin(free: Interval, start: number, duration: number): boolean {
  return start >= free.start && endOf(start, duration) <= free.end;
}

export function sortByStart<T extends Interval>(intervals: readonly T[]): T[] {
  return [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
}

export function excludingId<T extends Slot>(slots: readonly T[], id: string | undefined): T[] {
  return id === undefined ? [...slots] : slots.filter((slot) => slot.id !== id);
}

/** Gaps not covered by any booking, clipped to `within`, in chronological order. */
export function freeIntervals(booked: readonly Interval[], within: Interval = OPENING): Interval[] {
  const gaps: Interval[] = [];
  let cursor = within.start;
  for (const slot of sortByStart(booked)) {
    if (slot.end <= within.start || slot.start >= within.end) continue;
    if (slot.start > cursor) gaps.push({ start: cursor, end: Math.min(slot.start, within.end) });
    cursor = Math.max(cursor, slot.end);
    if (cursor >= within.end) break;
  }
  if (cursor < within.end) gaps.push({ start: cursor, end: within.end });
  return gaps;
}

/** Is `start` a legal start for `duration` given the existing bookings? */
export function isValidStart(
  booked: readonly Interval[],
  start: number,
  duration: number,
  options: StartOptions = {},
): boolean {
  if (start % STEP !== 0) return false;
  if (!fitsWithin(options.overtime ? OPENING_WITH_OVERTIME : OPENING, start, duration)) return false;
  const candidate = { start, end: endOf(start, duration) };
  return peakOverlap(booked, candidate) < (options.alongside ? CAPACITY : 1);
}

/** Every quarter-hour start where the full appointment fits without touching another booking. */
export function validStartTimes(booked: readonly Interval[], duration: number, options: StartOptions = {}): number[] {
  const close = options.overtime ? OVERTIME_CLOSE : CLOSE;
  const starts: number[] = [];
  for (let start = OPEN; endOf(start, duration) <= close; start += STEP) {
    if (isValidStart(booked, start, duration, options)) starts.push(start);
  }
  return starts;
}

/** Starts that fit only because they run past closing: the overtime choices. */
export function overtimeStartTimes(booked: readonly Interval[], duration: number): number[] {
  return validStartTimes(booked, duration, { overtime: true }).filter((start) => endOf(start, duration) > CLOSE);
}

/**
 * Starts that fit only by sharing the time with a client already booked. These
 * are never offered on their own: the user picks one knowing who is there.
 */
export function sharedStartTimes(booked: readonly Interval[], duration: number, options: StartOptions = {}): number[] {
  const free = new Set(validStartTimes(booked, duration, options));
  return validStartTimes(booked, duration, { ...options, alongside: true }).filter((start) => !free.has(start));
}

/** A run of shared start times that all sit with the same clients. */
export interface SharedBlock<T extends Slot = Slot> {
  /** The one start shown: the same time as a client already there, when that fits. */
  start: number;
  /** The rest of the run, earliest first, shown only when asked for. */
  others: number[];
  /** The bookings already in this time, earliest first. */
  with: T[];
}

/**
 * Shared start times folded into one entry per busy stretch, so a time that is
 * already taken reads as one line ("12:00 – 1:00 PM with Priya") instead of a
 * quarter-hour list of every way to overlap it.
 */
export function sharedBlocks<T extends Slot>(
  booked: readonly T[],
  starts: readonly number[],
  duration: number,
): SharedBlock<T>[] {
  const blocks: SharedBlock<T>[] = [];
  let run: number[] = [];
  let runWith: T[] = [];
  let runKey = "";
  const flush = () => {
    if (run.length === 0) return;
    const aligned = run.find((start) => runWith.some((slot) => slot.start === start));
    const start = aligned ?? run[0];
    blocks.push({ start, others: run.filter((s) => s !== start), with: runWith });
  };
  for (const start of [...starts].sort((a, b) => a - b)) {
    const companions = sharedWith(booked, { start, end: endOf(start, duration) });
    const key = companions.map((slot) => slot.id).join(",");
    const continues = run.length > 0 && key === runKey && start - run[run.length - 1] === STEP;
    if (!continues) {
      flush();
      run = [];
      runWith = companions;
      runKey = key;
    }
    run.push(start);
  }
  flush();
  return blocks;
}

/** The other bookings covering some of the same minutes, earliest first. */
export function sharedWith<T extends Slot>(slots: readonly T[], slot: Interval & { id?: string }): T[] {
  return sortByStart(slots.filter((other) => other.id !== slot.id && overlaps(other, slot)));
}

/** True when a booking runs past closing. Such bookings never count towards Day or Evening availability. */
export function isOvertime(slot: Interval): boolean {
  return slot.end > CLOSE;
}

/** Earliest legal start for `duration`, or null when the day cannot take it. */
export function earliestStart(booked: readonly Interval[], duration: number): number | null {
  return validStartTimes(booked, duration)[0] ?? null;
}

export interface PeriodAvailability {
  period: Period;
  /** Unbooked minutes inside the period, whether or not they are long enough to book. */
  freeMinutes: number;
  bookedMinutes: number;
  /** True when at least one 30-minute appointment could still start inside the period. */
  hasSlot: boolean;
}

export function periodAvailability(booked: readonly Interval[], period: Period): PeriodAvailability {
  const window = PERIODS[period];
  const freeMinutes = freeIntervals(booked, window).reduce((sum, gap) => sum + length(gap), 0);
  const bookedMinutes = booked.reduce((sum, slot) => sum + overlapMinutes(slot, window), 0);
  const hasSlot = validStartTimes(booked, MIN_DURATION).some(
    (start) => start >= window.start && start < window.end,
  );
  return { period, freeMinutes, bookedMinutes, hasSlot };
}

export function isPeriodFullyBooked(booked: readonly Interval[], period: Period): boolean {
  return !periodAvailability(booked, period).hasSlot;
}

export function isDayFullyBooked(booked: readonly Interval[]): boolean {
  return isPeriodFullyBooked(booked, "day");
}

export function isEveningFullyBooked(booked: readonly Interval[]): boolean {
  return isPeriodFullyBooked(booked, "evening");
}

/** The whole day is full when neither period can take another 30-minute appointment. */
export function isFullyBooked(booked: readonly Interval[]): boolean {
  return isDayFullyBooked(booked) && isEveningFullyBooked(booked);
}

export type TimelineEntry<T extends Slot> =
  | { kind: "booked"; slot: T }
  | { kind: "free"; start: number; end: number; bookable: boolean };

/** Bookings and the gaps between them, in order, across the opening hours. */
export function timeline<T extends Slot>(booked: readonly T[]): TimelineEntry<T>[] {
  const entries: TimelineEntry<T>[] = [];
  let cursor = OPEN;
  for (const slot of sortByStart(booked)) {
    if (slot.start > cursor) {
      entries.push({ kind: "free", start: cursor, end: slot.start, bookable: slot.start - cursor >= MIN_DURATION });
    }
    entries.push({ kind: "booked", slot });
    cursor = Math.max(cursor, slot.end);
  }
  if (cursor < CLOSE) {
    entries.push({ kind: "free", start: cursor, end: CLOSE, bookable: CLOSE - cursor >= MIN_DURATION });
  }
  return entries;
}

// ---- Time-of-day text ------------------------------------------------------

/** "11:45" or "11:45:00" → minutes since midnight. */
export function parseTime(text: string): number {
  const [hours, minutes] = text.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    throw new Error(`Invalid time: ${text}`);
  }
  return hours * 60 + minutes;
}

/** Minutes since midnight → "HH:MM" (24-hour), the form Postgres accepts. */
export function toTimeString(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Minutes since midnight → "11:45 AM". */
export function formatTime(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** 30 → "30 min", 60 → "1 hr", 90 → "1.5 hr", 195 → "3 hr 15 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} hr`;
  if (m === 30) return `${h}.5 hr`;
  return `${h} hr ${m} min`;
}

/** 16 * 60 → "4 PM", 11 * 60 → "11 AM". */
export function formatHour(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12} ${h24 >= 12 ? "PM" : "AM"}`;
}
