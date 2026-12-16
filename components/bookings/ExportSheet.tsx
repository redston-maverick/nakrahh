"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { fetchAppointmentsBetween } from "@/lib/appointments";
import { type ISODate, addDays, formatFull, startOfMonth } from "@/lib/dates";
import { downloadFile, exportFileName, toExportSheet } from "@/lib/export";
import { HORIZON_DAYS } from "@/lib/scheduling";
import { XLSX_MIME, buildXlsx } from "@/lib/xlsx";
import { BusyLabel } from "@/components/ui/Loader";
import { Sheet } from "@/components/ui/Sheet";
import { DatePicker } from "@/components/schedule/DatePicker";
import styles from "./ExportSheet.module.css";

interface Props {
  open: boolean;
  supabase: SupabaseClient;
  today: ISODate;
  onClose: () => void;
}

/** Pick two dates, get a spreadsheet of every booking between them. */
export function ExportSheet({ open, supabase, today, onClose }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title="Export">
      {open && <ExportForm supabase={supabase} today={today} />}
    </Sheet>
  );
}

function ExportForm({
  supabase,
  today,
}: {
  supabase: SupabaseClient;
  today: ISODate;
}) {
  const [from, setFrom] = useState<ISODate>(startOfMonth(today));
  const [to, setTo] = useState<ISODate>(today);
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);

  const maxDate = addDays(today, HORIZON_DAYS);
  const backwards = from > to;

  async function download() {
    if (busy || backwards) return;
    setBusy(true);
    setNote(null);
    const list = await fetchAppointmentsBetween(supabase, from, to);
    setBusy(false);
    if (!list) {
      setNote({ text: "Couldn't load those bookings. Please try again.", ok: false });
      return;
    }
    if (list.length === 0) {
      setNote({ text: "No bookings between those dates.", ok: false });
      return;
    }
    downloadFile(
      exportFileName(from, to),
      buildXlsx(toExportSheet(list, from, to)),
      XLSX_MIME,
    );
    setNote({
      text: `${list.length} ${list.length === 1 ? "booking" : "bookings"} saved to your downloads.`,
      ok: true,
    });
  }

  return (
    <div className={styles.body}>
      <div className={styles.dates}>
        <DateButton
          label="From"
          value={from}
          onClick={() => setPicking("from")}
        />
        <DateButton label="To" value={to} onClick={() => setPicking("to")} />
      </div>

      {backwards ? (
        <p className="error">The first date must come before the second.</p>
      ) : (
        <p className={styles.hint}>
          One row per booking, cancelled ones included. Opens in Excel, Numbers
          or Google Sheets.
        </p>
      )}

      {note && (
        <p className={note.ok ? styles.message : "error"}>{note.text}</p>
      )}

      <button
        type="button"
        className={`btn btn-primary ${styles.download}`}
        onClick={download}
        disabled={busy || backwards}
      >
        <BusyLabel busy={busy}>Download spreadsheet</BusyLabel>
      </button>

      <DatePicker
        open={picking !== null}
        value={picking === "to" ? to : from}
        today={today}
        maxDate={maxDate}
        onPick={(picked) => {
          if (picking === "to") setTo(picked);
          else setFrom(picked);
          setPicking(null);
          setNote(null);
        }}
        onClose={() => setPicking(null)}
      />
    </div>
  );
}

function DateButton({
  label,
  value,
  onClick,
}: {
  label: string;
  value: ISODate;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.dateButton} onClick={onClick}>
      <span className={styles.badge}>
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      </span>
      <span className={styles.dateText}>
        <span className={styles.dateLabel}>{label}</span>
        <span className={styles.dateValue}>{formatFull(value)}</span>
      </span>
      <svg
        className={styles.chevron}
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
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}
