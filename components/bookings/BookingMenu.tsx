"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { type Appointment, addedBy, doneBy, formatInr } from "@/lib/appointments";
import { formatFull } from "@/lib/dates";
import { endOf, formatDuration, formatTime } from "@/lib/scheduling";
import { Sheet } from "@/components/ui/Sheet";
import { BookingPhotos } from "@/components/schedule/BookingPhotos";
import styles from "./BookingMenu.module.css";

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Look at the whole record. */
function EyeIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" {...STROKE} aria-hidden="true">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/** Move the booking to another day or time. */
function CalendarArrowIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" {...STROKE} aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3 10h18" />
      <path d="M9 15.5h6m0 0-2-2m2 2-2 2" />
    </svg>
  );
}

/** Call the booking off. */
function CancelIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" {...STROKE} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M15 9l-6 6M9 9l6 6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" {...STROKE} aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="2.5" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

interface MenuProps {
  appointment: Appointment | null;
  /** False for a cancelled booking, or one older than yesterday. */
  editable: boolean;
  /** True when being an admin is the only reason it is still open. */
  openByAdmin?: boolean;
  onSeeMore: () => void;
  onReschedule: () => void;
  onCancel: () => void;
  onClose: () => void;
}

/** What you can do with one booking: look at it, move it, call it off. */
export function BookingMenu({
  appointment,
  editable,
  openByAdmin,
  onSeeMore,
  onReschedule,
  onCancel,
  onClose,
}: MenuProps) {
  return (
    <Sheet
      open={appointment !== null}
      onClose={onClose}
      title={appointment?.clientName ?? "Booking"}
    >
      {appointment && (
        <div className={styles.menu}>
          <p className={styles.menuLine}>
            {formatFull(appointment.date)} · {formatTime(appointment.start)}
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.action} onClick={onSeeMore}>
              <span className={`${styles.badge} ${styles.badgeNeutral}`}>
                <EyeIcon />
              </span>
              See more
            </button>
            {editable && (
              <button
                type="button"
                className={styles.action}
                onClick={onReschedule}
              >
                <span className={`${styles.badge} ${styles.badgeGreen}`}>
                  <CalendarArrowIcon />
                </span>
                Reschedule
              </button>
            )}
            {editable && (
              <button
                type="button"
                className={`${styles.action} ${styles.danger}`}
                onClick={onCancel}
              >
                <span className={`${styles.badge} ${styles.badgeDanger}`}>
                  <CancelIcon />
                </span>
                Cancel booking
              </button>
            )}
          </div>
          {openByAdmin && (
            <p className={styles.note}>
              You can change this because you&apos;re the boss.
            </p>
          )}
          {!editable && (
            <p className={styles.note}>
              <LockIcon />
              {appointment.cancelledAt
                ? "This booking was cancelled. It stays on record."
                : "Bookings can only be changed up to a day after they happened."}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

interface DetailsProps {
  appointment: Appointment | null;
  currentUserId: string | null;
  supabase: SupabaseClient;
  onClose: () => void;
}

/** Everything written down about one booking. Read only. */
export function BookingDetails({
  appointment,
  currentUserId,
  supabase,
  onClose,
}: DetailsProps) {
  const cancelled = appointment?.cancelledAt != null;
  const who = appointment ? addedBy(appointment, currentUserId) : null;
  const did = appointment ? doneBy(appointment) : null;

  return (
    <Sheet
      open={appointment !== null}
      onClose={onClose}
      title={appointment?.clientName ?? "Booking"}
    >
      {appointment && (
        <div className={styles.details}>
          <div
            className={`${styles.ticket} ${cancelled ? styles.ticketOff : ""}`}
          >
            <span className={`serif tnum ${styles.ticketTime}`}>
              {formatTime(appointment.start)} –{" "}
              {formatTime(
                endOf(appointment.start, appointment.durationMinutes),
              )}
            </span>
            <span className={styles.ticketDate}>
              {formatFull(appointment.date)}
            </span>
            <span className={styles.chip}>
              {cancelled ? "Cancelled" : "Booked"} ·{" "}
              {formatDuration(appointment.durationMinutes)}
            </span>
          </div>

          <dl className={styles.lines}>
            {appointment.phone && (
              <Line
                label="Phone"
                value={
                  <a
                    className={styles.phone}
                    href={`tel:${appointment.phone.replace(/[^\d+]/g, "")}`}
                  >
                    {appointment.phone}
                  </a>
                }
              />
            )}
            {appointment.serviceName && (
              <Line label="Service" value={appointment.serviceName} />
            )}
            {appointment.amountInr !== null && (
              <Line
                label="Cost"
                value={
                  <span className="tnum">
                    {formatInr(appointment.amountInr)}
                  </span>
                }
              />
            )}
            {did && <Line label="Done by" value={did} />}
            {who && <Line label="Added by" value={who} />}
          </dl>

          <div className={styles.photos}>
            <BookingPhotos
              supabase={supabase}
              appointmentId={appointment.id}
              readOnly={cancelled}
            />
          </div>
        </div>
      )}
    </Sheet>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className={styles.line}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{value}</dd>
    </div>
  );
}
