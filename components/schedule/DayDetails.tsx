"use client";

import {
  type Appointment,
  addedBy,
  sharingLabel,
  toSlot,
} from "@/lib/appointments";
import { type ISODate, formatLong } from "@/lib/dates";
import { BookingRow } from "./BookingRow";
import { dayStatus } from "./dayStatus";
import styles from "./DayDetails.module.css";

interface Props {
  date: ISODate;
  today: ISODate;
  past: boolean;
  /** Marked as the weekly off. */
  closed: boolean;
  currentUserId: string | null;
  appointments: Appointment[];
  onSelect: (appointment: Appointment) => void;
  onOpenDay: (date: ISODate) => void;
}

/** A compact look at one day, shown under the week and month calendars for the tapped date. */
export function DayDetails({
  date,
  today,
  past,
  closed,
  currentUserId,
  appointments,
  onSelect,
  onOpenDay,
}: Props) {
  const slots = appointments.map(toSlot);
  const status = dayStatus(slots, past, closed);

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <div className={styles.heading}>
          <span className={styles.title}>
            {date === today ? "Today · " : ""}
            {formatLong(date)}
          </span>
          <span
            className={`${styles.status} ${past ? "" : status.closed ? styles.statusClosed : status.full ? styles.statusFull : styles.statusFree}`}
          >
            {[status.count, status.detail].filter(Boolean).join(" · ")}
          </span>
        </div>
        <button
          type="button"
          className={styles.open}
          onClick={() => onOpenDay(date)}
        >
          Open day
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {appointments.length === 0 ? (
        <p className={styles.empty}>
          {past
            ? "No bookings that day."
            : closed
              ? "Nothing booked."
              : "Nothing booked yet."}
        </p>
      ) : (
        <ul className={styles.list}>
          {slots.map((slot) => (
            <BookingRow
              key={slot.id}
              appointment={slot.appointment}
              who={addedBy(slot.appointment, currentUserId)}
              shared={sharingLabel(slots, slot)}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
