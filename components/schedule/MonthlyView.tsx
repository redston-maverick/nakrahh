"use client";

import { type Appointment, toSlot } from "@/lib/appointments";
import { type ISODate, dayOfMonth, isSameMonth } from "@/lib/dates";
import { isFullyBooked } from "@/lib/scheduling";
import { isClosed } from "@/lib/weekly-off";
import { DayDetails } from "./DayDetails";
import { PanelBones } from "./ScheduleSkeleton";
import styles from "./MonthlyView.module.css";

interface Props {
  date: ISODate;
  today: ISODate;
  /** Last date that can be opened or booked. */
  limit: ISODate;
  currentUserId: string | null;
  /** Dates marked as the weekly off. */
  offDays: readonly ISODate[];
  /** Every date on the calendar grid, whole weeks, Monday first. */
  days: ISODate[];
  appointments: Appointment[];
  loading: boolean;
  onSelectDay: (date: ISODate) => void;
  onOpenDay: (date: ISODate) => void;
  onSelect: (appointment: Appointment) => void;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function MonthlyView({
  date,
  today,
  limit,
  currentUserId,
  offDays,
  days,
  appointments,
  loading,
  onSelectDay,
  onOpenDay,
  onSelect,
}: Props) {
  // The day numbers never depend on data, so the grid stays put; only the markers and the day panel wait.
  const pending = loading && appointments.length === 0;
  const known = pending ? [] : appointments;

  return (
    <div aria-busy={loading}>
      <div className={styles.weekdays} aria-hidden="true">
        {WEEKDAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className={styles.grid} role="grid">
        {days.map((day) => {
          const onDay = known.filter((a) => a.date === day);
          const closed = isClosed(day, today, offDays);
          const full =
            !closed &&
            day >= today &&
            onDay.length > 0 &&
            isFullyBooked(onDay.map(toSlot));
          const beyond = day > limit;
          const classes = [
            styles.cell,
            isSameMonth(day, date) && !beyond ? "" : styles.outside,
            day === today ? styles.today : "",
            full ? styles.full : "",
            closed ? styles.closed : "",
            day === date ? styles.selected : "",
          ].join(" ");
          return (
            <button
              key={day}
              type="button"
              className={classes}
              onClick={() => onSelectDay(day)}
              disabled={beyond}
              aria-pressed={day === date}
              aria-label={`${day}${beyond ? ", not open yet" : closed ? ", weekly off" : full ? ", fully booked" : onDay.length ? `, ${onDay.length} booked` : ""}`}
            >
              <span className={`tnum ${styles.number}`}>{dayOfMonth(day)}</span>
              {onDay.length > 0 && !full && (
                <span className={styles.dot} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {pending ? (
        <PanelBones />
      ) : (
        <DayDetails
          date={date}
          today={today}
          past={date < today}
          closed={isClosed(date, today, offDays)}
          currentUserId={currentUserId}
          appointments={appointments.filter((a) => a.date === date)}
          onSelect={onSelect}
          onOpenDay={onOpenDay}
        />
      )}
    </div>
  );
}
