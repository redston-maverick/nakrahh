"use client";

import { useState } from "react";
import {
  type ISODate,
  addMonths,
  dayOfMonth,
  formatFull,
  formatMonthYear,
  isSameMonth,
  monthGrid,
  startOfMonth,
} from "@/lib/dates";
import { Sheet } from "@/components/ui/Sheet";
import styles from "./DatePicker.module.css";

interface Props {
  open: boolean;
  value: ISODate;
  today: ISODate;
  /** Last date that can be booked. */
  maxDate: ISODate;
  /** Dates marked as the weekly off: shown struck through, still pickable. */
  isOff?: (date: ISODate) => boolean;
  onPick: (date: ISODate) => void;
  onClose: () => void;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** A month calendar for picking a booking date. Any past day works (for logging what already happened); the future stops at the booking horizon. */
export function DatePicker({
  open,
  value,
  today,
  maxDate,
  isOff,
  onPick,
  onClose,
}: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Choose a date">
      {open && (
        <Calendar
          value={value}
          today={today}
          maxDate={maxDate}
          isOff={isOff}
          onPick={onPick}
        />
      )}
    </Sheet>
  );
}

function Calendar({
  value,
  today,
  maxDate,
  isOff,
  onPick,
}: Omit<Props, "open" | "onClose">) {
  const [month, setMonth] = useState<ISODate>(startOfMonth(value));
  const canGoForward = addMonths(month, 1) <= maxDate;

  return (
    <div className={styles.body}>
      <div className={styles.monthRow}>
        <button
          type="button"
          className={styles.arrow}
          onClick={() => setMonth(addMonths(month, -1))}
          aria-label="Previous month"
        >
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
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className={`serif ${styles.monthTitle}`}>
          {formatMonthYear(month)}
        </span>
        <button
          type="button"
          className={styles.arrow}
          onClick={() => setMonth(addMonths(month, 1))}
          disabled={!canGoForward}
          aria-label="Next month"
        >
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
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      <div className={styles.weekdays} aria-hidden="true">
        {WEEKDAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className={styles.grid} role="grid">
        {monthGrid(month).map((day) => {
          const outside = !isSameMonth(day, month);
          const disabled = day > maxDate;
          const classes = [
            styles.cell,
            outside ? styles.outside : "",
            day === today ? styles.today : "",
            isOff?.(day) ? styles.off : "",
            day === value ? styles.selected : "",
          ].join(" ");
          return (
            <button
              key={day}
              type="button"
              className={classes}
              disabled={disabled}
              aria-pressed={day === value}
              aria-label={`${formatFull(day)}${isOff?.(day) ? ", weekly off" : ""}`}
              onClick={() => onPick(day)}
            >
              <span className={`tnum ${styles.number}`}>{dayOfMonth(day)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
