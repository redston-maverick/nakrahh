"use client";

import { useCallback, useMemo, useState } from "react";
import { type Appointment } from "@/lib/appointments";
import {
  type ISODate,
  addDays,
  addMonths,
  formatLong,
  formatMonthYear,
  formatWeekRange,
  isSameMonth,
  monthGrid,
  startOfMonth,
  startOfWeek,
} from "@/lib/dates";
import { HORIZON_DAYS } from "@/lib/scheduling";
import { isClosed } from "@/lib/weekly-off";
import { useAppointments } from "@/lib/useAppointments";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useToday } from "@/lib/useToday";
import { useOffDays } from "@/lib/useOffDays";
import {
  type ScheduleView,
  saveScheduleView,
  useSavedScheduleView,
} from "@/lib/view-preference";
import { Dock } from "@/components/ui/Dock";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { Segmented } from "@/components/ui/Segmented";
import { AppointmentSheet, type SheetState } from "./AppointmentSheet";
import { DailyView } from "./DailyView";
import { ScheduleSkeleton } from "./ScheduleSkeleton";
import { MonthlyView } from "./MonthlyView";
import { WeeklyView } from "./WeeklyView";
import styles from "./ScheduleScreen.module.css";

const VIEW_OPTIONS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const satisfies readonly { value: ScheduleView; label: string }[];

export function ScheduleScreen() {
  const today = useToday();
  const savedView = useSavedScheduleView();
  const [chosenDate, setDate] = useState<ISODate | null>(null);
  const [chosenView, setView] = useState<ScheduleView | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);

  const date = chosenDate ?? today;
  const view = chosenView ?? savedView ?? "day";

  const changeView = useCallback((next: ScheduleView) => {
    setView(next);
    saveScheduleView(next);
  }, []);

  const openDay = useCallback(
    (day: ISODate) => {
      setDate(day);
      changeView("day");
    },
    [changeView],
  );

  if (!date || !today) return <ScheduleSkeleton />;

  return (
    <ScheduleBody
      date={date}
      today={today}
      view={view}
      sheet={sheet}
      onDate={setDate}
      onView={changeView}
      onOpenDay={openDay}
      onSheet={setSheet}
    />
  );
}

interface BodyProps {
  date: ISODate;
  today: ISODate;
  view: ScheduleView;
  sheet: SheetState | null;
  onDate: (date: ISODate) => void;
  onView: (view: ScheduleView) => void;
  onOpenDay: (date: ISODate) => void;
  onSheet: (state: SheetState | null) => void;
}

function ScheduleBody({
  date,
  today,
  view,
  sheet,
  onDate,
  onView,
  onOpenDay,
  onSheet,
}: BodyProps) {
  const grid = useMemo(() => monthGrid(date), [date]);
  const { appointments, loading, error, refresh, apply } = useAppointments(
    grid[0],
    grid[grid.length - 1],
  );
  const me = useCurrentUser();
  const weeklyOff = useOffDays();
  const offDays = weeklyOff.offDates;

  const limit = addDays(today, HORIZON_DAYS);
  const next =
    view === "day"
      ? addDays(date, 1)
      : view === "week"
        ? addDays(date, 7)
        : addMonths(date, 1);
  const canGoForward =
    view === "day"
      ? next <= limit
      : view === "week"
        ? startOfWeek(next) <= limit
        : startOfMonth(next) <= limit;

  const step = (direction: 1 | -1) => {
    if (direction === 1) {
      if (canGoForward) onDate(next < limit ? next : limit);
      return;
    }
    if (view === "day") onDate(addDays(date, -1));
    else if (view === "week") onDate(addDays(date, -7));
    else onDate(addMonths(date, -1));
  };

  const heading = headingFor(view, date, today);

  const handleSaved = (saved: Appointment[]) => {
    saved.forEach(apply);
    onSheet(null);
    if (saved[0]) onDate(saved[0].date);
  };

  const openCreate = () => onSheet({ mode: "create", date });

  return (
    <PullToRefresh
      onRefresh={() => {
        refresh();
        weeklyOff.refresh();
      }}
      busy={loading}
    >
      <div
        className={`${styles.screen} ${date !== today ? styles.awayFromToday : ""}`}
      >
        <header className={styles.header}>
          <div className={styles.dateRow}>
            <button
              type="button"
              className={styles.arrow}
              onClick={() => step(-1)}
              aria-label={`Previous ${view}`}
            >
              <Chevron direction="left" />
            </button>
            <div className={styles.heading}>
              <span className="eyebrow">{heading.eyebrow}</span>
              <h1 className={`serif ${styles.title}`}>{heading.title}</h1>
            </div>
            <button
              type="button"
              className={styles.arrow}
              onClick={() => step(1)}
              disabled={!canGoForward}
              aria-label={`Next ${view}`}
            >
              <Chevron direction="right" />
            </button>
          </div>
        </header>

        {error ? (
          <div className={styles.errorBox}>
            <p className="error">{error}</p>
            <button type="button" className="btn btn-quiet" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : view === "day" ? (
          <DailyView
            date={date}
            past={date < today}
            closed={isClosed(date, today, offDays)}
            onWeeklyOff={
              me.canSetOffDays && date >= today
                ? (off) => weeklyOff.setOff(date, off)
                : undefined
            }
            currentUserId={me.id}
            appointments={appointments.filter((a) => a.date === date)}
            loading={loading}
            onSelect={(appointment) => onSheet({ mode: "edit", appointment })}
          />
        ) : view === "week" ? (
          <WeeklyView
            date={date}
            today={today}
            limit={limit}
            currentUserId={me.id}
            offDays={offDays}
            appointments={appointments}
            loading={loading}
            onSelectDay={onDate}
            onOpenDay={onOpenDay}
            onSelect={(appointment) => onSheet({ mode: "edit", appointment })}
          />
        ) : (
          <MonthlyView
            date={date}
            today={today}
            limit={limit}
            currentUserId={me.id}
            offDays={offDays}
            days={grid}
            appointments={appointments}
            loading={loading}
            onSelectDay={onDate}
            onOpenDay={onOpenDay}
            onSelect={(appointment) => onSheet({ mode: "edit", appointment })}
          />
        )}

        <Dock>
          {date !== today && (
            <button
              type="button"
              className={styles.todayPill}
              onClick={() => onDate(today)}
            >
              Back to today
            </button>
          )}
          <div className={styles.switcher}>
            <Segmented
              label="Schedule view"
              size="sm"
              value={view}
              options={VIEW_OPTIONS}
              onChange={onView}
            />
          </div>
          <button type="button" className={styles.add} onClick={openCreate}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add booking
          </button>
        </Dock>

        <AppointmentSheet
          state={sheet}
          today={today}
          maxDate={limit}
          onClose={() => onSheet(null)}
          onSaved={handleSaved}
          onAddAlongside={(appointment) =>
            onSheet({
              mode: "create",
              date: appointment.date,
              alongside: appointment,
            })
          }
        />
      </div>
    </PullToRefresh>
  );
}

function headingFor(
  view: ScheduleView,
  date: ISODate,
  today: ISODate,
): { eyebrow: string; title: string } {
  if (view === "day") {
    const [weekday, ...rest] = formatLong(date).split(" ");
    const relative =
      date === today
        ? "Today"
        : date === addDays(today, 1)
          ? "Tomorrow"
          : date === addDays(today, -1)
            ? "Yesterday"
            : null;
    return {
      eyebrow: relative ? `${relative} · ${weekday}` : weekday,
      title: rest.join(" "),
    };
  }
  if (view === "week") {
    const thisWeek = startOfWeek(today);
    const week = startOfWeek(date);
    const relative =
      week === thisWeek
        ? "This week"
        : week === addDays(thisWeek, 7)
          ? "Next week"
          : week === addDays(thisWeek, -7)
            ? "Last week"
            : "Week";
    return { eyebrow: relative, title: formatWeekRange(date) };
  }
  const [month, year] = formatMonthYear(date).split(" ");
  return {
    eyebrow: isSameMonth(date, today) ? `This month · ${year}` : year,
    title: month,
  };
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction === "left" ? (
        <path d="M15 5l-7 7 7 7" />
      ) : (
        <path d="M9 5l7 7-7 7" />
      )}
    </svg>
  );
}
