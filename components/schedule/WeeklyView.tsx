"use client";

import { type Appointment, toSlot } from "@/lib/appointments";
import { type ISODate, dayOfMonth, formatWeekday, weekDays } from "@/lib/dates";
import { CLOSE, DAY_END, OPEN } from "@/lib/scheduling";
import { isClosed } from "@/lib/weekly-off";
import { DayDetails } from "./DayDetails";
import { dayStatus } from "./dayStatus";
import { WeekBones } from "./ScheduleSkeleton";
import styles from "./WeeklyView.module.css";

interface Props {
  date: ISODate;
  today: ISODate;
  /** Last date that can be opened or booked. */
  limit: ISODate;
  currentUserId: string | null;
  /** Dates marked as the weekly off. */
  offDays: readonly ISODate[];
  appointments: Appointment[];
  loading: boolean;
  onSelectDay: (date: ISODate) => void;
  onOpenDay: (date: ISODate) => void;
  onSelect: (appointment: Appointment) => void;
}

const SPAN = CLOSE - OPEN;
const pct = (minutes: number) => `${((minutes - OPEN) / SPAN) * 100}%`;

export function WeeklyView({
  date,
  today,
  limit,
  currentUserId,
  offDays,
  appointments,
  loading,
  onSelectDay,
  onOpenDay,
  onSelect,
}: Props) {
  if (loading && appointments.length === 0) return <WeekBones />;

  return (
    <ol className={styles.list} aria-busy={loading}>
      {weekDays(date).map((day) => {
        const onDay = appointments.filter((a) => a.date === day);
        const slots = onDay.map(toSlot);
        const past = day < today;
        const beyond = day > limit;
        const closed = isClosed(day, today, offDays);
        const status = dayStatus(slots, past, closed);
        const selected = day === date;
        return (
          <li key={day} className={selected ? styles.selectedItem : undefined}>
            <button
              type="button"
              className={`${styles.row} ${beyond ? styles.beyond : ""}`}
              onClick={() => onSelectDay(day)}
              disabled={beyond}
              aria-pressed={selected}
              aria-label={[
                `${formatWeekday(day)} ${dayOfMonth(day)}`,
                beyond ? "not open yet" : status.count,
                beyond ? "" : status.detail,
              ]
                .filter(Boolean)
                .join(", ")}
            >
              <span
                className={`${styles.date} ${day === today ? styles.dateToday : ""}`}
              >
                <span className={styles.weekday}>{formatWeekday(day)}</span>
                <span className={`tnum ${styles.dayNumber}`}>
                  {dayOfMonth(day)}
                </span>
              </span>
              <span
                className={`${styles.strip} ${past || closed ? styles.stripPast : ""}`}
                aria-hidden="true"
              >
                <span className={styles.tick} style={{ left: pct(DAY_END) }} />
                {slots.map((slot) => (
                  <span
                    key={slot.id}
                    className={styles.segment}
                    style={{
                      left: pct(slot.start),
                      width: `${((slot.end - slot.start) / SPAN) * 100}%`,
                    }}
                  />
                ))}
              </span>
              <span className={styles.status}>
                {beyond ? (
                  <span className={styles.count}>Not open yet</span>
                ) : (
                  <>
                    {status.count && (
                      <span className={styles.count}>{status.count}</span>
                    )}
                    {status.detail && (
                      <span
                        className={`${styles.detail} ${status.count ? "" : styles.detailOnly} ${status.closed ? styles.detailClosed : status.full ? styles.detailFull : styles.detailFree}`}
                      >
                        {status.detail}
                      </span>
                    )}
                  </>
                )}
              </span>
            </button>
            {selected && (
              <DayDetails
                date={day}
                today={today}
                past={past}
                closed={closed}
                currentUserId={currentUserId}
                appointments={onDay}
                onSelect={onSelect}
                onOpenDay={onOpenDay}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
