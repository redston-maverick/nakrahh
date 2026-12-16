/**
 * The appointment record, its database shape, and the writes the app performs.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { type ISODate, addDays } from "./dates.ts";
import {
  type Duration,
  type Slot,
  endOf,
  isDuration,
  parseTime,
  sharedWith,
  toTimeString,
} from "./scheduling.ts";

export interface Appointment {
  id: string;
  clientName: string;
  date: ISODate;
  /** Minutes since midnight, salon time. */
  start: number;
  durationMinutes: Duration;
  serviceName: string | null;
  /** Contact number, if the client left one. */
  phone: string | null;
  /** Price in whole rupees, if written down. */
  amountInr: number | null;
  createdAt: string;
  /** Who added it: the user's id and the part of their email before the @. Null for rows added outside the app. */
  createdBy: string | null;
  createdByHandle: string | null;
  /** Who did the appointment, picked from the nail technicians. Null on bookings made before this was asked for. */
  servedBy: string | null;
  servedByHandle: string | null;
  /** Set when the booking was cancelled. A cancelled booking stays on record but frees its time. */
  cancelledAt: string | null;
}

/** What the user fills in. Everything else the database supplies. */
export interface AppointmentInput {
  clientName: string;
  date: ISODate;
  start: number;
  durationMinutes: Duration;
  serviceName: string | null;
  phone: string | null;
  amountInr: number | null;
  /** Who did it. Both fields are set together, or both left null. */
  servedBy: string | null;
  servedByHandle: string | null;
}

export interface AppointmentRow {
  id: string;
  client_name: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  service_name: string | null;
  phone: string | null;
  amount_inr: number | null;
  created_at: string;
  created_by: string | null;
  created_by_handle: string | null;
  served_by: string | null;
  served_by_handle: string | null;
  cancelled_at: string | null;
}

export const TABLE = "appointments";

export function fromRow(row: AppointmentRow): Appointment {
  if (!isDuration(row.duration_minutes)) {
    throw new Error(`Unexpected duration in database: ${row.duration_minutes}`);
  }
  return {
    id: row.id,
    clientName: row.client_name,
    date: row.date,
    start: parseTime(row.start_time),
    durationMinutes: row.duration_minutes,
    serviceName: row.service_name,
    phone: row.phone ?? null,
    amountInr: row.amount_inr ?? null,
    createdAt: row.created_at,
    createdBy: row.created_by ?? null,
    createdByHandle: row.created_by_handle ?? null,
    servedBy: row.served_by ?? null,
    servedByHandle: row.served_by_handle ?? null,
    cancelledAt: row.cancelled_at ?? null,
  };
}

/** "you" for the signed-in user's own bookings, "@handle" for a colleague's, null when unknown. */
export function addedBy(
  appointment: Appointment,
  currentUserId: string | null,
): string | null {
  if (appointment.createdBy && appointment.createdBy === currentUserId)
    return "you";
  if (appointment.createdByHandle) return `@${appointment.createdByHandle}`;
  return null;
}

/**
 * "Asha" or "Nail staff 2" as it is for a technician's name; "@handle" for a
 * bare sign-in handle on an older booking. Handles come from emails and are
 * always lower case; the database always gives a name a capital letter, so the
 * two never mix.
 */
export function personLabel(handle: string): string {
  return /^[^A-Z\s]+$/.test(handle) ? `@${handle}` : handle;
}

/** The technician's name ("Asha"), or null when nobody was recorded. */
export function doneBy(appointment: Appointment): string | null {
  return appointment.servedBy === null || appointment.servedByHandle === null
    ? null
    : personLabel(appointment.servedByHandle);
}

function toRow(input: AppointmentInput) {
  return {
    client_name: input.clientName.trim(),
    date: input.date,
    start_time: toTimeString(input.start),
    duration_minutes: input.durationMinutes,
    service_name: input.serviceName?.trim() || null,
    phone: input.phone?.trim() || null,
    amount_inr: input.amountInr,
    served_by: input.servedBy,
    served_by_handle: input.servedBy === null ? null : input.servedByHandle,
  };
}

const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** 1500 → "₹1,500". */
export function formatInr(amount: number): string {
  return `₹${INR.format(amount)}`;
}

/** "800", " 1,500 " → 1500; anything that is not a sensible whole-rupee amount → null. */
export function parseInr(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  if (digits === "") return null;
  const value = Number(digits);
  return value >= 0 && value <= 1_000_000 ? value : null;
}

/** Digits and the punctuation people write phone numbers with. */
export function cleanPhone(text: string): string {
  return text.replace(/[^\d+\-() ]/g, "").slice(0, 20);
}

/** Empty is fine — the field is optional. Anything shorter than 4 characters is a slip. */
export function isValidPhone(text: string): boolean {
  const trimmed = text.trim();
  return trimmed === "" || (trimmed.length >= 4 && trimmed.length <= 20);
}

/** How far back a booking may still be cancelled or rescheduled: yesterday counts, older does not. */
export const EDIT_WINDOW_DAYS = 1;

/**
 * Can this booking still be cancelled or rescheduled today? An admin is not held
 * to the edit window and may change a booking of any age. A cancelled booking is
 * a closed record for everyone, admin included.
 */
export function isEditable(
  appointment: Appointment,
  today: ISODate,
  isAdmin = false,
): boolean {
  if (appointment.cancelledAt !== null) return false;
  return isAdmin || appointment.date >= addDays(today, -EDIT_WINDOW_DAYS);
}

/** True when being an admin is the only reason this booking is still open. */
export function isOpenByAdmin(
  appointment: Appointment,
  today: ISODate,
  isAdmin: boolean,
): boolean {
  return isAdmin && !isEditable(appointment, today) && isEditable(appointment, today, true);
}

export interface AppointmentSlot extends Slot {
  appointment: Appointment;
}

export function toSlot(appointment: Appointment): AppointmentSlot {
  return {
    id: appointment.id,
    start: appointment.start,
    end: endOf(appointment.start, appointment.durationMinutes),
    appointment,
  };
}

/**
 * Who else is booked over the same minutes: "with Priya", or "with Priya +1"
 * when more than one. Null when the booking has its time to itself.
 */
export function sharingLabel(
  slots: readonly AppointmentSlot[],
  slot: AppointmentSlot,
): string | null {
  const others = sharedWith(slots, slot);
  if (others.length === 0) return null;
  const [first, ...rest] = others;
  return rest.length === 0
    ? `with ${first.appointment.clientName}`
    : `with ${first.appointment.clientName} +${rest.length}`;
}

export function sortAppointments(list: readonly Appointment[]): Appointment[] {
  return [...list].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start,
  );
}

export type SaveResult =
  | { ok: true; appointment: Appointment }
  | { ok: false; kind: "conflict" | "invalid" | "error"; message: string };

const CONFLICT_MESSAGE =
  "That time just filled up. Availability has been refreshed.";
const INVALID_MESSAGE = "That appointment does not fit the salon's hours.";
const GENERIC_MESSAGE = "Something went wrong. Please try again.";

function describe(error: { code?: string }): { ok: false; kind: "conflict" | "invalid" | "error"; message: string } {
  // 23P01: the database's capacity rule refused the row — the time is already full.
  if (error.code === "23P01")
    return { ok: false, kind: "conflict", message: CONFLICT_MESSAGE };
  // 23514 check_violation: hours, duration or quarter-hour rule.
  if (error.code === "23514")
    return { ok: false, kind: "invalid", message: INVALID_MESSAGE };
  return { ok: false, kind: "error", message: GENERIC_MESSAGE };
}

export async function createAppointment(
  supabase: SupabaseClient,
  input: AppointmentInput,
): Promise<SaveResult> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(toRow(input))
    .select()
    .single();
  if (error) return describe(error);
  return { ok: true, appointment: fromRow(data as AppointmentRow) };
}

export type SaveManyResult =
  | { ok: true; appointments: Appointment[] }
  | { ok: false; kind: "conflict" | "invalid" | "error"; message: string };

/**
 * Two clients booked into the same time in one go. Both rows are written by a
 * single statement, so either both are saved or neither is.
 */
export async function createAppointments(
  supabase: SupabaseClient,
  inputs: readonly AppointmentInput[],
): Promise<SaveManyResult> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(inputs.map(toRow))
    .select();
  if (error) return describe(error);
  return { ok: true, appointments: (data as AppointmentRow[]).map(fromRow) };
}

export async function updateAppointment(
  supabase: SupabaseClient,
  id: string,
  input: AppointmentInput,
): Promise<SaveResult> {
  const { data, error } = await supabase
    .from(TABLE)
    .update(toRow(input))
    .eq("id", id)
    .select()
    .single();
  if (error) return describe(error);
  return { ok: true, appointment: fromRow(data as AppointmentRow) };
}

/** The date of the oldest appointment on record, or null when there are none. */
export async function fetchEarliestDate(
  supabase: SupabaseClient,
): Promise<ISODate | null> {
  const { data } = await supabase
    .from(TABLE)
    .select("date")
    .order("date")
    .limit(1);
  const rows = (data ?? []) as Pick<AppointmentRow, "date">[];
  return rows[0]?.date ?? null;
}

/** Supabase caps a single response, so long ranges are read a page at a time. */
const PAGE_SIZE = 1000;

/**
 * Every booking between two dates, cancelled ones included, oldest first.
 * Used by the export, so it must return the whole range, not just the first page.
 */
export async function fetchAppointmentsBetween(
  supabase: SupabaseClient,
  start: ISODate,
  end: ISODate,
): Promise<Appointment[] | null> {
  const all: Appointment[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .gte("date", start)
      .lte("date", end)
      .order("date")
      .order("start_time")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) return null;
    const page = (data ?? []) as AppointmentRow[];
    all.push(...page.map(fromRow));
    if (page.length < PAGE_SIZE) return all;
  }
}

/** Cancel keeps the row for the record but frees its time. Returns the updated appointment. */
export async function cancelAppointment(
  supabase: SupabaseClient,
  id: string,
): Promise<SaveResult> {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ cancelled_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) return describe(error);
  return { ok: true, appointment: fromRow(data as AppointmentRow) };
}
