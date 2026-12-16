/**
 * Bookings for a chosen stretch of dates, as an Excel sheet.
 * Cancelled bookings are included and marked, so the sheet is the whole record.
 */
import { type Appointment, personLabel } from "./appointments.ts";
import { type ISODate, formatWeekday } from "./dates.ts";
import { endOf, formatDuration, formatTime } from "./scheduling.ts";
import { type CellValue, type Column, type Sheet } from "./xlsx.ts";

export const EXPORT_COLUMNS: readonly Column[] = [
  { title: "Date", width: 12 },
  { title: "Day", width: 7 },
  { title: "Start", width: 10 },
  { title: "End", width: 10 },
  { title: "Length", width: 10 },
  { title: "Client", width: 22 },
  { title: "Phone", width: 16 },
  { title: "Service", width: 22 },
  { title: "Amount (INR)", width: 13 },
  { title: "Status", width: 11 },
  { title: "Done by", width: 16 },
  { title: "Added by", width: 16 },
];

export function toExportRow(appointment: Appointment): CellValue[] {
  return [
    appointment.date,
    formatWeekday(appointment.date),
    formatTime(appointment.start),
    formatTime(endOf(appointment.start, appointment.durationMinutes)),
    formatDuration(appointment.durationMinutes),
    appointment.clientName,
    appointment.phone,
    appointment.serviceName,
    appointment.amountInr,
    appointment.cancelledAt ? "Cancelled" : "Booked",
    appointment.servedByHandle ? personLabel(appointment.servedByHandle) : null,
    appointment.createdByHandle ? `@${appointment.createdByHandle}` : null,
  ];
}

export function toExportSheet(
  list: readonly Appointment[],
  from: ISODate,
  to: ISODate,
): Sheet {
  return {
    name: sheetName(from, to),
    columns: EXPORT_COLUMNS,
    rows: list.map(toExportRow),
  };
}

/** Excel sheet names cap at 31 characters and cannot hold : \ / ? * [ ]. */
function sheetName(from: ISODate, to: ISODate): string {
  return from === to ? `Bookings ${from}` : `${from} to ${to}`;
}

/** "Nakrahh bookings 2026-09-01 to 2026-09-30.xlsx" */
export function exportFileName(from: ISODate, to: ISODate): string {
  return from === to
    ? `Nakrahh bookings ${from}.xlsx`
    : `Nakrahh bookings ${from} to ${to}.xlsx`;
}

/** Hands the finished file to the browser's downloads. */
export function downloadFile(
  fileName: string,
  bytes: Uint8Array,
  mime: string,
): void {
  downloadBlob(fileName, new Blob([bytes as unknown as BlobPart], { type: mime }));
}

/** The same, for anything already built as a blob, such as a rendered picture. */
export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  // Safari needs the URL to outlive the click by a moment.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
