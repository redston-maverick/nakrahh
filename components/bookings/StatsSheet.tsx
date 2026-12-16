"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import {
  fetchAppointmentsBetween,
  fetchEarliestDate,
  formatInr,
  personLabel,
} from "@/lib/appointments";
import {
  type ISODate,
  dayOfMonth,
  formatMonthYear,
  formatWeekRange,
  formatWeekday,
} from "@/lib/dates";
import {
  type Period,
  type PeriodKind,
  comparisonLabel,
  periodOf,
  shiftPeriod,
} from "@/lib/periods";
import { type PeriodStats, periodStats } from "@/lib/stats";
import { Bone, SkeletonRegion } from "@/components/ui/Skeleton";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import styles from "./StatsSheet.module.css";

interface Props {
  open: boolean;
  supabase: SupabaseClient;
  today: ISODate;
  onClose: () => void;
}

const KIND_OPTIONS: { value: PeriodKind; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

/** The owner's week or month in numbers. Only the boss sees this. */
export function StatsSheet({ open, supabase, today, onClose }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Stats">
      {open && <StatsBody supabase={supabase} today={today} />}
    </Sheet>
  );
}

function StatsBody({
  supabase,
  today,
}: {
  supabase: SupabaseClient;
  today: ISODate;
}) {
  const [kind, setKind] = useState<PeriodKind>("week");
  // The period on screen, kept as its first day so switching week and month
  // stays near the same date.
  const [anchor, setAnchor] = useState<ISODate>(today);
  const period = periodOf(kind, anchor);
  const current = periodOf(kind, today);
  const [attempt, setAttempt] = useState(0);
  // The date of the first booking ever written down: undefined until known.
  const [earliest, setEarliest] = useState<ISODate | null | undefined>(
    undefined,
  );
  // The figures are stamped with the period and the try they came from, so a
  // slow answer for last week never shows up under this week's heading.
  const [result, setResult] = useState<{
    key: string;
    stats: PeriodStats | null;
  } | null>(null);

  const key = `${period.kind}:${period.start}:${attempt}`;
  const answered = result !== null && result.key === key;
  const stats = answered ? result.stats : null;
  const failed = answered && result.stats === null;

  useEffect(() => {
    let stop = false;
    fetchEarliestDate(supabase).then((date) => {
      if (!stop) setEarliest(date);
    });
    return () => {
      stop = true;
    };
  }, [supabase, attempt]);

  useEffect(() => {
    if (earliest === undefined) return;
    let stop = false;
    const p = periodOf(kind, anchor);
    // The period asked for plus the one before it, so the comparison is real.
    fetchAppointmentsBetween(supabase, shiftPeriod(p, -1).start, p.end).then(
      (list) => {
        if (stop) return;
        setResult({
          key: `${p.kind}:${p.start}:${attempt}`,
          stats: list === null ? null : periodStats(list, p, today),
        });
      },
    );
    return () => {
      stop = true;
    };
  }, [supabase, kind, anchor, attempt, today, earliest]);

  // Nothing to step back to before the first booking on record.
  const first = earliest ? periodOf(kind, earliest).start : current.start;

  return (
    <div className={styles.body}>
      <div className={styles.controls}>
        <Segmented
          label="Period"
          value={kind}
          options={KIND_OPTIONS}
          onChange={(next) => {
            setKind(next);
            // From this week, land on this month (and back). From an older
            // period, land on the one it starts in, but never before the
            // first booking on record.
            setAnchor(
              period.start === current.start
                ? today
                : earliest && period.start < earliest
                  ? earliest
                  : period.start,
            );
          }}
        />
        <PeriodStepper
          period={period}
          current={current}
          atFirst={period.start <= first}
          atLatest={period.start >= current.start}
          onChange={(next) => setAnchor(next.start)}
        />
      </div>

      {failed ? (
        <div className={styles.errorBox}>
          <p className="error">
            Couldn&apos;t load this {period.kind}.
          </p>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </button>
        </div>
      ) : stats === null ? (
        <StatsBones />
      ) : (
        <Figures stats={stats} />
      )}
    </div>
  );
}

/** "This week", "Last week", "12 – 18 October"; "This month", "September 2026". */
function periodName(period: Period, current: Period): string {
  if (period.start === current.start) return `This ${period.kind}`;
  if (period.start === shiftPeriod(current, -1).start)
    return `Last ${period.kind}`;
  return period.kind === "week"
    ? formatWeekRange(period.start)
    : formatMonthYear(period.start);
}

function PeriodStepper({
  period,
  current,
  atFirst,
  atLatest,
  onChange,
}: {
  period: Period;
  current: Period;
  atFirst: boolean;
  atLatest: boolean;
  onChange: (period: Period) => void;
}) {
  const named = periodName(period, current);
  const dates =
    period.kind === "week"
      ? formatWeekRange(period.start)
      : formatMonthYear(period.start);
  return (
    <div className={styles.stepper}>
      <button
        type="button"
        className={styles.step}
        onClick={() => onChange(shiftPeriod(period, -1))}
        disabled={atFirst}
        aria-label={`Previous ${period.kind}`}
      >
        <Chevron back />
      </button>
      <span className={styles.periodName}>
        <span className={`serif ${styles.month}`}>{named}</span>
        {named !== dates && <span className={styles.dates}>{dates}</span>}
      </span>
      <button
        type="button"
        className={styles.step}
        onClick={() => onChange(shiftPeriod(period, 1))}
        disabled={atLatest}
        aria-label={`Next ${period.kind}`}
      >
        <Chevron />
      </button>
    </div>
  );
}

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={back ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

/** "+₹2,000 vs this time last week", or nothing when there is no fair comparison. */
function versus(
  now: number,
  before: number | null,
  stats: PeriodStats,
  show: (n: number) => string,
): string | undefined {
  if (before === null) return undefined;
  const diff = now - before;
  const label = comparisonLabel(stats.period.kind, stats.partial);
  if (diff === 0) return `same ${label.replace("vs ", "as ")}`;
  return `${diff > 0 ? "+" : "−"}${show(Math.abs(diff))} ${label}`;
}

function Figures({ stats }: { stats: PeriodStats }) {
  const unit = stats.period.kind;
  const earnedVs = versus(
    stats.earnings,
    stats.previous.earnings,
    stats,
    formatInr,
  );
  const bookingsVs = versus(
    stats.bookings,
    stats.previous.bookings,
    stats,
    String,
  );
  const diff =
    stats.previous.earnings === null
      ? 0
      : stats.earnings - stats.previous.earnings;

  if (stats.bookings === 0 && stats.cancelled === 0) {
    return (
      <p className={styles.empty}>
        {stats.ahead > 0
          ? `Nothing done yet this ${unit}. ${stats.ahead} booked ahead.`
          : `Nothing booked this ${unit}.`}
      </p>
    );
  }

  return (
    <>
      <section className={`royal ${styles.headline} ${styles.hero}`}>
        <span className="eyebrow">
          {stats.partial ? "Earned so far" : "Earned"}
        </span>
        <span className={`serif tnum ${styles.big}`}>
          {formatInr(stats.earnings)}
        </span>
        {earnedVs && (
          <span
            className={`tnum ${styles.delta} ${diff > 0 ? styles.up : diff < 0 ? styles.down : ""}`}
          >
            {earnedVs}
          </span>
        )}
        {stats.ahead > 0 && (
          <span className={styles.delta}>{stats.ahead} more booked ahead</span>
        )}
      </section>

      <section className={styles.tiles}>
        <Tile
          label="Bookings"
          value={String(stats.bookings)}
          note={bookingsVs}
        />
        <Tile
          label="Average"
          value={stats.averageInr === null ? "—" : formatInr(stats.averageInr)}
          note="per booking"
        />
        <Tile
          label="Clients"
          value={String(stats.clients)}
          note={
            stats.regulars.length > 0
              ? `${stats.regulars.length} came more than once`
              : undefined
          }
        />
        <Tile label="Two at once" value={String(stats.doubleBookings)} />
      </section>

      {stats.people.length > 0 && (
        <Block title="Who did the work">
          <ul className={styles.rows}>
            {stats.people.map((person) => (
              <li key={person.id} className={styles.row}>
                <span className={styles.rowName}>{personLabel(person.handle)}</span>
                <span className={styles.rowMeta}>
                  {person.bookings}{" "}
                  {person.bookings === 1 ? "booking" : "bookings"}
                </span>
                <span className={`tnum ${styles.rowValue}`}>
                  {formatInr(person.earnings)}
                </span>
              </li>
            ))}
            {stats.withoutPerson > 0 && (
              <li className={`${styles.row} ${styles.rowQuiet}`}>
                <span className={styles.rowName}>Not recorded</span>
                <span className={styles.rowMeta}>
                  {stats.withoutPerson}{" "}
                  {stats.withoutPerson === 1 ? "booking" : "bookings"}
                </span>
                <span className={styles.rowValue} />
              </li>
            )}
          </ul>
        </Block>
      )}

      {stats.regulars.length > 0 && (
        <Block title="Regulars">
          <ul className={styles.rows}>
            {stats.regulars.map((client) => (
              <li key={client.name} className={styles.row}>
                <span className={styles.rowName}>{client.name}</span>
                <span className={styles.rowMeta}>
                  {client.visits} visits · last{" "}
                  {formatWeekday(client.lastVisit)}{" "}
                  {dayOfMonth(client.lastVisit)}
                </span>
                <span className={`tnum ${styles.rowValue}`}>
                  {client.earnings > 0 ? formatInr(client.earnings) : ""}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {stats.days.length > 0 && (
        <Block
          title="Day by day"
          note={
            stats.bestDay
              ? `Best day ${formatWeekday(stats.bestDay.date)} ${dayOfMonth(stats.bestDay.date)} · ${formatInr(stats.bestDay.earnings)}`
              : undefined
          }
        >
          <ul className={styles.rows}>
            {stats.days.map((day) => (
              <li key={day.date} className={styles.row}>
                <span className={`tnum ${styles.rowName}`}>
                  {formatWeekday(day.date)} {dayOfMonth(day.date)}
                  {stats.partial && day.date === stats.through && (
                    <span className={styles.today}>Today</span>
                  )}
                </span>
                <span className={styles.rowMeta}>
                  {day.bookings} {day.bookings === 1 ? "booking" : "bookings"}
                </span>
                <span className={`tnum ${styles.rowValue}`}>
                  {day.earnings > 0 ? formatInr(day.earnings) : "—"}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  /** Left out when the number speaks for itself. */
  note?: string;
}) {
  return (
    <div className={styles.tile}>
      <span className="eyebrow">{label}</span>
      <span className={`serif tnum ${styles.tileValue}`}>{value}</span>
      {note && <span className={styles.tileNote}>{note}</span>}
    </div>
  );
}

function Block({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.block}>
      <h3 className={styles.blockTitle}>{title}</h3>
      {note && <p className={styles.blockNote}>{note}</p>}
      {children}
    </section>
  );
}

/** The same shapes the figures take, so the sheet does not jump when they land. */
function StatsBones() {
  return (
    <SkeletonRegion label="Loading stats" className={styles.bones}>
      <div className={styles.headline}>
        <Bone w={90} h={11} />
        <Bone w={170} h={38} />
        <Bone w={130} h={12} />
      </div>
      <div className={styles.tiles}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.tile}>
            <Bone w={64} h={11} />
            <Bone w={80} h={30} />
            <Bone w={96} h={11} />
          </div>
        ))}
      </div>
      <div className={styles.block}>
        <Bone w={110} h={14} />
        <div className={styles.boneRows}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={styles.boneRow}>
              <Bone w={i % 2 ? "38%" : "30%"} h={14} />
              <Bone w={62} h={14} />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
