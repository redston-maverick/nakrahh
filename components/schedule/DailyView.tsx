"use client";

import { useMemo, useState } from "react";
import {
  type Appointment,
  addedBy,
  formatInr,
  sharingLabel,
  toSlot,
} from "@/lib/appointments";
import { type ISODate, formatFull } from "@/lib/dates";
import {
  type Period,
  formatDuration,
  formatTime,
  isFullyBooked,
  isOvertime,
  periodAvailability,
  timeline,
} from "@/lib/scheduling";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { SkeletonRegion } from "@/components/ui/Skeleton";
import { DayBones } from "./ScheduleSkeleton";
import styles from "./DailyView.module.css";

interface Props {
  date: ISODate;
  /** Before today: no availability shown, only what was booked. */
  past: boolean;
  /** Marked as the weekly off. Shown as closed, but bookings are still allowed. */
  closed: boolean;
  /** Mark or clear this date as the weekly off. Only passed for admins and managers, on today or later. */
  onWeeklyOff?: (off: boolean) => Promise<boolean>;
  currentUserId: string | null;
  appointments: Appointment[];
  loading: boolean;
  onSelect: (appointment: Appointment) => void;
}

const PERIOD_LABELS: Record<Period, { name: string; hours: string }> = {
  day: { name: "Day", hours: "11 AM – 4 PM" },
  evening: { name: "Evening", hours: "4 – 8 PM" },
};

export function DailyView({
  date,
  past,
  closed,
  onWeeklyOff,
  currentUserId,
  appointments,
  loading,
  onSelect,
}: Props) {
  const slots = useMemo(() => appointments.map(toSlot), [appointments]);
  const entries = useMemo(
    () => timeline(slots).filter((entry) => !past || entry.kind === "booked"),
    [slots, past],
  );
  const fullDay = isFullyBooked(slots);
  const [confirmingOff, setConfirmingOff] = useState(false);
  const [changingOff, setChangingOff] = useState(false);
  const [offError, setOffError] = useState(false);

  async function changeWeeklyOff(off: boolean) {
    if (!onWeeklyOff || changingOff) return;
    setChangingOff(true);
    setOffError(false);
    const ok = await onWeeklyOff(off);
    setChangingOff(false);
    setConfirmingOff(false);
    if (!ok) setOffError(true);
  }

  if (loading && appointments.length === 0) {
    return (
      <SkeletonRegion label="Loading appointments">
        <DayBones />
      </SkeletonRegion>
    );
  }

  return (
    <section className={styles.root}>
      {past ? null : closed ? (
        <div
          className={`${styles.chip} ${styles.chipClosed} ${styles.chipWide}`}
        >
          Weekly off · closed
        </div>
      ) : fullDay ? (
        <div className={`${styles.chip} ${styles.chipFull} ${styles.chipWide}`}>
          Fully booked · Day and Evening
        </div>
      ) : (
        <div className={styles.periods}>
          {(["day", "evening"] as Period[]).map((period) => {
            const availability = periodAvailability(slots, period);
            const { name, hours } = PERIOD_LABELS[period];
            return (
              <div
                key={period}
                className={`${styles.chip} ${availability.hasSlot ? "" : styles.chipFull}`}
              >
                <span className={styles.chipName}>{name}</span>
                <span className={styles.chipHours}>{hours}</span>
                <span className={styles.chipStatus}>
                  {availability.hasSlot
                    ? `${formatDuration(availability.freeMinutes)} free`
                    : "Fully booked"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <ol className={styles.timeline}>
        {entries.map((entry) =>
          entry.kind === "booked" ? (
            <li key={entry.slot.id}>
              <button
                type="button"
                className={styles.booked}
                onClick={() => onSelect(entry.slot.appointment)}
              >
                <span className={`tnum ${styles.time}`}>
                  <span>{formatTime(entry.slot.start)}</span>
                  <span className={styles.timeEnd}>
                    {formatTime(entry.slot.end)}
                  </span>
                </span>
                <span className={styles.details}>
                  <span className={styles.client}>
                    {entry.slot.appointment.clientName}
                  </span>
                  <span className={styles.meta}>
                    {entry.slot.appointment.serviceName
                      ? `${entry.slot.appointment.serviceName} · `
                      : ""}
                    {formatDuration(entry.slot.appointment.durationMinutes)}
                    {entry.slot.appointment.amountInr !== null && (
                      <span className={`tnum ${styles.amount}`}>
                        {" "}
                        · {formatInr(entry.slot.appointment.amountInr)}
                      </span>
                    )}
                    {addedBy(entry.slot.appointment, currentUserId) && (
                      <span className={styles.who}>
                        {" "}
                        · {addedBy(entry.slot.appointment, currentUserId)}
                      </span>
                    )}
                    {sharingLabel(slots, entry.slot) && (
                      <span className={styles.sharedWith}>
                        {" "}
                        · {sharingLabel(slots, entry.slot)}
                      </span>
                    )}
                    {isOvertime(entry.slot) && (
                      <span className={styles.overtime}> · Overtime</span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          ) : (
            <li
              key={`free-${entry.start}`}
              className={`${styles.free} ${entry.bookable ? "" : styles.freeShort}`}
            >
              <span className={`tnum ${styles.time}`}>
                {formatTime(entry.start)}
              </span>
              <span className={styles.freeLabel}>
                {entry.bookable
                  ? `Free · ${formatDuration(entry.end - entry.start)}`
                  : `${entry.end - entry.start} min gap`}
              </span>
            </li>
          ),
        )}
      </ol>

      {appointments.length === 0 && (
        <div className={styles.empty}>
          <p className={`serif ${styles.emptyTitle}`}>
            {past
              ? "No bookings"
              : closed
                ? "Weekly off"
                : "Nothing booked yet"}
          </p>
          {!past && !closed && <p className="status">Open 11 AM – 8 PM</p>}
        </div>
      )}

      {onWeeklyOff && (
        <div className={styles.weeklyOff}>
          {offError && (
            <p className="error" role="alert">
              Couldn&apos;t change the weekly off. Please try again.
            </p>
          )}
          <button
            type="button"
            className={styles.weeklyOffLink}
            onClick={() =>
              closed ? changeWeeklyOff(false) : setConfirmingOff(true)
            }
            disabled={changingOff}
          >
            {closed ? "Remove weekly off" : "Mark as weekly off"}
          </button>
        </div>
      )}

      {onWeeklyOff && (
        <ConfirmSheet
          open={confirmingOff}
          title="Mark as weekly off?"
          detail={formatFull(date)}
          confirmLabel="Mark as weekly off"
          busy={changingOff}
          onConfirm={() => changeWeeklyOff(true)}
          onClose={() => setConfirmingOff(false)}
        />
      )}
    </section>
  );
}
