"use client";

import { type Appointment, formatInr } from "@/lib/appointments";
import { formatDuration, formatTime } from "@/lib/scheduling";
import styles from "./BookingRow.module.css";

interface Props {
  appointment: Appointment;
  /** "you" or "@handle"; shown after the service and length. */
  who?: string | null;
  /** "with Priya" when another client holds the same time. */
  shared?: string | null;
  /** When given, the row is tappable and opens the booking. Without it, the row is a plain record. */
  onSelect?: (appointment: Appointment) => void;
  /** When given, a three-dot button at the end of the row opens this booking's actions. */
  onMenu?: (appointment: Appointment) => void;
}

/** One compact booking line: time, client, service and length. */
export function BookingRow({
  appointment,
  who,
  shared,
  onSelect,
  onMenu,
}: Props) {
  const content = (
    <>
      <span className={`tnum ${styles.time}`}>
        {formatTime(appointment.start)}
      </span>
      <span className={styles.text}>
        <span className={styles.client}>{appointment.clientName}</span>
        <span className={styles.meta}>
          {appointment.serviceName ? `${appointment.serviceName} · ` : ""}
          {formatDuration(appointment.durationMinutes)}
          {appointment.amountInr !== null && (
            <span className={`tnum ${styles.amount}`}>
              {" "}
              · {formatInr(appointment.amountInr)}
            </span>
          )}
          {who && <span className={styles.who}> · {who}</span>}
          {shared && <span className={styles.sharedWith}> · {shared}</span>}
          {appointment.cancelledAt && (
            <span className={styles.cancelled}> · Cancelled</span>
          )}
        </span>
      </span>
    </>
  );
  return (
    <li className={styles.item}>
      {onSelect ? (
        <button
          type="button"
          className={styles.row}
          onClick={() => onSelect(appointment)}
        >
          {content}
        </button>
      ) : (
        <div className={styles.row}>{content}</div>
      )}
      {onMenu && (
        <button
          type="button"
          className={styles.menuButton}
          onClick={() => onMenu(appointment)}
          aria-label={`Options for ${appointment.clientName}`}
          aria-haspopup="dialog"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="12" cy="5" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="12" cy="19" r="1.7" />
          </svg>
        </button>
      )}
    </li>
  );
}
