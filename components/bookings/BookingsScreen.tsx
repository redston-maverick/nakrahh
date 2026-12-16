"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  type AnalyticsSummary,
  summarize,
} from "@/lib/analytics";
import {
  type PeriodKind,
  comparisonLabel,
  periodOf,
  shiftPeriod,
} from "@/lib/periods";
import { Segmented } from "@/components/ui/Segmented";
import {
  type Appointment,
  type AppointmentSlot,
  addedBy,
  cancelAppointment,
  fetchEarliestDate,
  isEditable,
  isOpenByAdmin,
  sharingLabel,
  toSlot,
} from "@/lib/appointments";
import {
  type ISODate,
  addDays,
  dayOfMonth,
  formatFull,
  formatShort,
  formatWeekday,
} from "@/lib/dates";
import { HORIZON_DAYS, formatTime } from "@/lib/scheduling";
import { createClient } from "@/lib/supabase/client";
import { useAppointments } from "@/lib/useAppointments";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useToday } from "@/lib/useToday";
import {
  AppointmentSheet,
  type SheetState,
} from "@/components/schedule/AppointmentSheet";
import { BookingRow } from "@/components/schedule/BookingRow";
import { ChoiceList } from "@/components/ui/ChoiceList";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { Sheet } from "@/components/ui/Sheet";
import { BookingDetails, BookingMenu } from "./BookingMenu";
import { BookingsSkeleton } from "./BookingsSkeleton";
import { ExportSheet } from "./ExportSheet";
import { StatsSheet } from "./StatsSheet";
import styles from "./BookingsScreen.module.css";

const PAGE_DAYS = 60;

type Range = "all" | "upcoming" | "past" | "cancelled";
const RANGE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
] as const satisfies readonly { value: Range; label: string }[];

/** Every booking, three ways: what is coming up, what happened, what was called off. Shared by everyone. */
export function BookingsScreen() {
  const today = useToday();
  return (
    <div className={styles.screen}>
      {today ? (
        <BookingsBody today={today} />
      ) : (
        <>
          <Header
            filterLabel={null}
            onFilter={() => {}}
            onReset={() => {}}
            onInsights={() => {}}
          />
          <BookingsSkeleton withHeader={false} />
        </>
      )}
    </div>
  );
}

interface HeaderProps {
  /** Text for the pill when a filter is active, e.g. "Upcoming · You"; null when showing everything. */
  filterLabel: string | null;
  onFilter: () => void;
  onReset: () => void;
  onInsights: () => void;
  /** Given only to the boss: the month's money, day by day. */
  onStats?: () => void;
}

function Header({ filterLabel, onFilter, onReset, onInsights, onStats }: HeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className={styles.header}>
      <div className={styles.topRow}>
        <span className={`serif ${styles.wordmark}`}>Nakrahh</span>
        <button
          type="button"
          className={styles.signOut}
          onClick={signOut}
          disabled={signingOut}
        >
          Sign out
        </button>
      </div>
      <div className={styles.titleRow}>
        <h1 className={`serif ${styles.title}`}>Bookings</h1>
        <span className={styles.titleActions}>
          {onStats && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={onStats}
              aria-label="Stats"
              aria-haspopup="dialog"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 15.5 9.5 9l4 4L20 6" />
                <path d="M15 6h5v5" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className={styles.iconButton}
            onClick={onInsights}
            aria-label="Insights"
            aria-haspopup="dialog"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M5 19V11M12 19V5M19 19v-8" />
            </svg>
          </button>
          <span
            className={`${styles.filterPill} ${filterLabel ? styles.filterPillActive : ""}`}
          >
            <button
              type="button"
              className={styles.filterMain}
              onClick={onFilter}
              aria-label="Filter"
              aria-haspopup="dialog"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              {filterLabel ?? "Filter"}
            </button>
            {filterLabel && (
              <button
                type="button"
                className={styles.filterReset}
                onClick={onReset}
                aria-label="Reset filter"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </span>
        </span>
      </div>
    </header>
  );
}

function BookingsBody({ today }: { today: ISODate }) {
  const me = useCurrentUser();
  const [range, setRange] = useState<Range>("all");
  const [who, setWho] = useState<string>("all"); // "all" | "me" | a handle
  const [pastDays, setPastDays] = useState(PAGE_DAYS);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [insightsKind, setInsightsKind] = useState<PeriodKind>("week");
  const [statsOpen, setStatsOpen] = useState(false);
  const [toCancel, setToCancel] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<Appointment | null>(null);
  const [detailsFor, setDetailsFor] = useState<Appointment | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const week = useMemo(() => periodOf("week", today), [today]);
  const month = useMemo(() => periodOf("month", today), [today]);
  // Far enough back for the bookings list and for Insights' comparisons.
  const start = [
    addDays(today, -pastDays),
    shiftPeriod(week, -1).start,
    shiftPeriod(month, -1).start,
  ].sort()[0];
  const limit = addDays(today, HORIZON_DAYS);

  const { supabase, appointments, cancelled, loading, error, refresh, apply } =
    useAppointments(start, limit);
  const [earliest, setEarliest] = useState<ISODate | null | undefined>(
    undefined,
  );

  useEffect(() => {
    let stop = false;
    fetchEarliestDate(supabase).then((date) => {
      if (!stop) setEarliest(date);
    });
    return () => {
      stop = true;
    };
  }, [supabase, appointments.length]);

  const slots = useMemo(
    () =>
      appointments.map((a) => ({
        ...toSlot(a),
        date: a.date,
        client: a.clientName,
        service: a.serviceName,
      })),
    [appointments],
  );
  // Live bookings by date, so a row can name whoever shares its time. Built from
  // the unfiltered list: a booking hidden by a filter still occupies the salon.
  const liveByDate = useMemo(() => {
    const byDate = new Map<ISODate, AppointmentSlot[]>();
    for (const a of appointments) {
      const list = byDate.get(a.date);
      if (list) list.push(toSlot(a));
      else byDate.set(a.date, [toSlot(a)]);
    }
    return byDate;
  }, [appointments]);

  const summary = useMemo(
    () => summarize(slots, insightsKind === "week" ? week : month, today),
    [slots, insightsKind, week, month, today],
  );

  // Everyone who has added a booking, besides the signed-in user. Filters appear only when there is someone else.
  const others = useMemo(() => {
    const handles = new Set<string>();
    for (const a of [...appointments, ...cancelled]) {
      if (a.createdByHandle && a.createdBy !== me.id)
        handles.add(a.createdByHandle);
    }
    return [...handles].sort();
  }, [appointments, cancelled, me.id]);

  const matchesWho = (a: Appointment) =>
    who === "all"
      ? true
      : who === "me"
        ? a.createdBy !== null && a.createdBy === me.id
        : a.createdByHandle === who;

  const windowStart = addDays(today, -pastDays);
  const list = useMemo(() => {
    if (range === "upcoming")
      return appointments.filter((a) => a.date >= today && matchesWho(a));
    if (range === "past")
      return appointments
        .filter((a) => a.date < today && a.date >= windowStart && matchesWho(a))
        .reverse();
    if (range === "cancelled") return cancelled.filter(matchesWho).reverse();
    // All: what is coming (today first), then what already happened (most recent first). Cancelled rows sit in place.
    const everything = [...appointments, ...cancelled].filter(
      (a) => a.date >= windowStart && matchesWho(a),
    );
    const byDateTime = (x: Appointment, y: Appointment) =>
      x.date < y.date ? -1 : x.date > y.date ? 1 : x.start - y.start;
    const ahead = everything.filter((a) => a.date >= today).sort(byDateTime);
    const earlier = everything
      .filter((a) => a.date < today)
      .sort(byDateTime)
      .reverse();
    return [...ahead, ...earlier];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, appointments, cancelled, today, windowStart, who, me.id]);

  const groups = useMemo(() => {
    const byDate = new Map<ISODate, Appointment[]>();
    for (const a of list)
      byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);
    return [...byDate.entries()];
  }, [list]);

  const filtered = range !== "all" || who !== "all";
  const hasEarlier =
    (range === "past" || range === "all") &&
    earliest !== undefined &&
    earliest !== null &&
    earliest < windowStart;

  async function confirmCancel() {
    if (!toCancel || cancelling) return;
    setCancelling(true);
    setCancelError(null);
    const result = await cancelAppointment(supabase, toCancel.id);
    setCancelling(false);
    if (!result.ok) {
      setCancelError(result.message);
      return;
    }
    apply(result.appointment);
    setToCancel(null);
  }

  const header = (
    <Header
      filterLabel={filtered ? filterLabel(range, who, others) : null}
      onFilter={() => setFilterOpen(true)}
      onReset={() => {
        setRange("all");
        setWho("all");
      }}
      onInsights={() => setInsightsOpen(true)}
      onStats={me.isAdmin ? () => setStatsOpen(true) : undefined}
    />
  );

  if (error) {
    return (
      <div className={styles.errorBox}>
        <p className="error">{error}</p>
        <button type="button" className="btn btn-quiet" onClick={refresh}>
          Try again
        </button>
      </div>
    );
  }

  if (loading && appointments.length === 0 && cancelled.length === 0) {
    return (
      <PullToRefresh onRefresh={refresh} busy={loading}>
        {header}
        <BookingsSkeleton withHeader={false} />
      </PullToRefresh>
    );
  }

  return (
    <PullToRefresh onRefresh={refresh} busy={loading}>
      {header}
      <div aria-busy={loading}>
        <section className={styles.section}>
          {groups.length === 0 ? (
            <p className={styles.empty}>
              {range === "all"
                ? "No bookings yet."
                : range === "upcoming"
                  ? "Nothing booked ahead."
                  : range === "past"
                    ? hasEarlier
                      ? `No bookings in the last ${pastDays} days.`
                      : "No past bookings yet."
                    : "No cancelled bookings."}
            </p>
          ) : (
            groups.map(([date, items], index) => (
              <div key={date} className={styles.group}>
                {range === "all" &&
                  date < today &&
                  (index === 0 || groups[index - 1][0] >= today) && (
                    <p className={styles.divider}>Earlier</p>
                  )}
                <h3 className={styles.groupDate}>
                  {date === today
                    ? "Today · "
                    : date === addDays(today, 1)
                      ? "Tomorrow · "
                      : ""}
                  {formatWeekday(date)} {formatShort(date)}
                </h3>
                <ul className={styles.list}>
                  {items.map((a) => (
                    <BookingRow
                      key={a.id}
                      appointment={a}
                      who={addedBy(a, me.id)}
                      shared={
                        a.cancelledAt
                          ? null
                          : sharingLabel(liveByDate.get(a.date) ?? [], toSlot(a))
                      }
                      onSelect={setDetailsFor}
                      onMenu={setMenuFor}
                    />
                  ))}
                </ul>
              </div>
            ))
          )}
          {(range === "past" || range === "all") &&
            (hasEarlier ? (
              <button
                type="button"
                className={`btn btn-quiet ${styles.more}`}
                onClick={() => setPastDays((d) => d + PAGE_DAYS)}
              >
                Show earlier
              </button>
            ) : (
              groups.length > 0 && <p className={styles.end}>End of list</p>
            ))}
        </section>
      </div>

      <Sheet
        open={insightsOpen}
        onClose={() => setInsightsOpen(false)}
        title="Insights"
      >
        <div className={styles.insightsBody}>
          <Segmented
            label="Period"
            value={insightsKind}
            options={PERIOD_OPTIONS}
            onChange={setInsightsKind}
          />
          <Insights summary={summary} />
          <InsightNotes summary={summary} />
          <button
            type="button"
            className={`btn ${styles.exportButton}`}
            onClick={() => {
              setInsightsOpen(false);
              setExportOpen(true);
            }}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" />
            </svg>
            Export to Excel
          </button>
        </div>
      </Sheet>

      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter"
      >
        <div className={styles.filterBody}>
          <ChoiceList
            label="Show"
            value={range}
            options={RANGE_OPTIONS}
            onChange={setRange}
          />
          <ChoiceList
            label="Added by"
            value={who}
            options={[
              { value: "all", label: "Everyone" },
              { value: "me", label: "You" },
              ...others.map((handle) => ({
                value: handle,
                label: `@${handle}`,
              })),
            ]}
            onChange={setWho}
          />
          <button
            type="button"
            className={`btn btn-primary ${styles.filterDone}`}
            onClick={() => setFilterOpen(false)}
          >
            Done
          </button>
        </div>
      </Sheet>

      <BookingMenu
        appointment={menuFor}
        editable={menuFor !== null && isEditable(menuFor, today, me.isAdmin)}
        openByAdmin={
          menuFor !== null && isOpenByAdmin(menuFor, today, me.isAdmin)
        }
        onSeeMore={() => {
          setDetailsFor(menuFor);
          setMenuFor(null);
        }}
        onReschedule={() => {
          if (menuFor) setSheet({ mode: "edit", appointment: menuFor });
          setMenuFor(null);
        }}
        onCancel={() => {
          setToCancel(menuFor);
          setMenuFor(null);
        }}
        onClose={() => setMenuFor(null)}
      />

      <BookingDetails
        appointment={detailsFor}
        currentUserId={me.id}
        supabase={supabase}
        onClose={() => setDetailsFor(null)}
      />

      <ConfirmSheet
        open={toCancel !== null}
        title="Cancel this booking?"
        detail={
          toCancel
            ? `${toCancel.clientName} · ${formatFull(toCancel.date)} · ${formatTime(toCancel.start)}${cancelError ? ` — ${cancelError}` : ""}`
            : undefined
        }
        confirmLabel="Cancel booking"
        busy={cancelling}
        onConfirm={confirmCancel}
        onClose={() => {
          setToCancel(null);
          setCancelError(null);
        }}
      />

      <StatsSheet
        open={statsOpen}
        supabase={supabase}
        today={today}
        onClose={() => setStatsOpen(false)}
      />

      <ExportSheet
        open={exportOpen}
        supabase={supabase}
        today={today}
        onClose={() => setExportOpen(false)}
      />

      <AppointmentSheet
        state={sheet}
        today={today}
        maxDate={limit}
        onClose={() => setSheet(null)}
        onSaved={(saved) => {
          saved.forEach(apply);
          setSheet(null);
        }}
        onAddAlongside={(appointment) =>
          setSheet({
            mode: "create",
            date: appointment.date,
            alongside: appointment,
          })
        }
      />
    </PullToRefresh>
  );
}

function whoLabel(who: string, others: string[]): string {
  if (who === "all") return "Everyone";
  if (who === "me") return "You";
  return others.includes(who) ? `@${who}` : "Everyone";
}

/** "Upcoming · You", "All · @meera", "Cancelled" — only the parts that differ from the default. */
function filterLabel(range: Range, who: string, others: string[]): string {
  const parts: string[] = [];
  if (range !== "all")
    parts.push(RANGE_OPTIONS.find((o) => o.value === range)?.label ?? "");
  if (who !== "all") parts.push(whoLabel(who, others));
  return parts.join(" · ");
}

const PERIOD_OPTIONS: { value: PeriodKind; label: string }[] = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

function Insights({ summary }: { summary: AnalyticsSummary }) {
  const diff =
    summary.previousTotal === null
      ? null
      : summary.totalBookings - summary.previousTotal;
  const unit = summary.period.kind === "week" ? "this week" : "this month";

  return (
    <section className={`royal ${styles.insights}`} aria-label={`Bookings ${unit}`}>
      <span className="eyebrow">Bookings so far</span>
      <span className={`serif tnum ${styles.statValue}`}>
        {summary.totalBookings}
      </span>
      {diff !== null && (
        <span
          className={`tnum ${styles.delta} ${diff > 0 ? styles.up : diff < 0 ? styles.down : ""}`}
        >
          {diff === 0
            ? `Same as ${summary.partial ? "this time " : ""}last ${summary.period.kind}`
            : `${diff > 0 ? "+" : "−"}${Math.abs(diff)} ${comparisonLabel(summary.period.kind, summary.partial)}`}
        </span>
      )}
      {summary.ahead > 0 && (
        <span className={styles.delta}>
          {summary.ahead} more booked {unit}
        </span>
      )}
    </section>
  );
}

/** Busiest day, peak hours, top service, regulars — one quiet line under the figure. */
function InsightNotes({ summary }: { summary: AnalyticsSummary }) {
  const notes = [
    summary.busiestDay &&
      `Busiest ${formatWeekday(summary.busiestDay.date)} ${dayOfMonth(summary.busiestDay.date)}`,
    summary.busiestHours && `Peak ${summary.busiestHours}`,
    summary.topService && `Top service ${summary.topService.name}`,
    summary.returningClients > 0 &&
      `${summary.returningClients} came more than once`,
  ].filter(Boolean);
  return notes.length > 0 ? (
    <p className={styles.notes}>{notes.join(" · ")}</p>
  ) : null;
}
