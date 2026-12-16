"use client";

import { useState } from "react";
import { type AppointmentSlot } from "@/lib/appointments";
import { type ISODate, formatLong } from "@/lib/dates";
import {
  type Duration,
  type SharedBlock,
  PERIODS,
  endOf,
  formatDuration,
  formatTime,
} from "@/lib/scheduling";
import { Sheet } from "@/components/ui/Sheet";
import styles from "./SlotPicker.module.css";

interface Props {
  open: boolean;
  date: ISODate;
  duration: Duration;
  /** Every start time that is completely free, earliest first. */
  slots: number[];
  /** Times that fit only by sharing with a client already booked, one entry per busy stretch. */
  shared: SharedBlock<AppointmentSlot>[];
  /** True when the slots run past closing. */
  overtime: boolean;
  selected: number | null;
  onPick: (start: number) => void;
  onClose: () => void;
}

/** The free slots for one date and length, grouped into Day and Evening. Tap one to choose it. */
export function SlotPicker({ open, onClose, ...rest }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Choose a time">
      {/* Mounted only while open, so it reopens folded up around the current choice. */}
      {open && <Slots {...rest} />}
    </Sheet>
  );
}

function Slots({
  date,
  duration,
  slots,
  shared,
  overtime,
  selected,
  onPick,
}: Omit<Props, "open" | "onClose">) {
  // Busy stretches show one time each; the rest open on request. A stretch
  // holding the current choice starts open so the choice is visible.
  const [expanded, setExpanded] = useState<Set<number>>(
    () =>
      new Set(
        shared
          .filter(
            (block) => selected !== null && block.others.includes(selected),
          )
          .map((block) => block.start),
      ),
  );
  const toggle = (key: number) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const groups = (
    overtime
      ? [{ label: "Overtime", hours: "ends after 8 PM", slots }]
      : [
          {
            label: "Day",
            hours: "11 AM – 4 PM",
            slots: slots.filter((s) => s < PERIODS.day.end),
          },
          {
            label: "Evening",
            hours: "4 – 8 PM",
            slots: slots.filter((s) => s >= PERIODS.evening.start),
          },
        ]
  ).filter((group) => group.slots.length > 0);

  return (
    <div className={styles.body}>
      <p className={styles.subtitle}>
        {formatLong(date)} · {formatDuration(duration)}
      </p>
      {groups.map((group) => (
        <section key={group.label} className={styles.group}>
          <h3 className={styles.groupTitle}>
            {group.label}{" "}
            <span className={styles.groupHours}>{group.hours}</span>
          </h3>
          <ul className={styles.list}>
            {group.slots.map((start) => {
              const isSelected = start === selected;
              return (
                <li key={start}>
                  <button
                    type="button"
                    className={styles.slot}
                    aria-pressed={isSelected}
                    onClick={() => onPick(start)}
                  >
                    <span className={`tnum ${styles.range}`}>
                      {formatTime(start)} – {formatTime(endOf(start, duration))}
                    </span>
                    {start === slots[0] && (
                      <span className={styles.tag}>Earliest</span>
                    )}
                    {isSelected && <Check />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {!overtime && shared.length > 0 && (
        <section className={styles.group}>
          <h3 className={styles.groupTitle}>
            Already booked{" "}
            <span className={styles.groupHours}>two clients at once</span>
          </h3>
          <ul className={styles.list}>
            {shared.map((block) => {
              const open = expanded.has(block.start);
              const names = block.with
                .map((slot) => slot.appointment.clientName)
                .join(", ");
              const starts = open
                ? [block.start, ...block.others].sort((a, b) => a - b)
                : [block.start];
              return (
                <li key={block.start}>
                  {starts.map((start) => (
                    <SharedSlot
                      key={start}
                      start={start}
                      duration={duration}
                      names={names}
                      selected={start === selected}
                      onPick={onPick}
                    />
                  ))}
                  {block.others.length > 0 && (
                    <button
                      type="button"
                      className={styles.moreTimes}
                      aria-expanded={open}
                      onClick={() => toggle(block.start)}
                    >
                      {open ? "Fewer start times" : "Other start times"}
                      <svg
                        className={open ? styles.moreOpen : undefined}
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
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function SharedSlot({
  start,
  duration,
  names,
  selected,
  onPick,
}: {
  start: number;
  duration: Duration;
  names: string;
  selected: boolean;
  onPick: (start: number) => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.slot} ${styles.slotShared}`}
      aria-pressed={selected}
      onClick={() => onPick(start)}
    >
      <span className={styles.sharedText}>
        <span className={`tnum ${styles.range}`}>
          {formatTime(start)} – {formatTime(endOf(start, duration))}
        </span>
        <span className={styles.sharedWith}>with {names}</span>
      </span>
      {selected && <Check />}
    </button>
  );
}

function Check() {
  return (
    <svg
      className={styles.check}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}
