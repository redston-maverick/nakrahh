"use client";

import { useMemo, useRef, useState } from "react";
import {
  type Appointment,
  type AppointmentInput,
  addedBy,
  cancelAppointment,
  cleanPhone,
  createAppointment,
  createAppointments,
  isEditable,
  isOpenByAdmin,
  isValidPhone,
  parseInr,
  toSlot,
  updateAppointment,
} from "@/lib/appointments";
import { type ISODate, addDays, formatFull, isISODate } from "@/lib/dates";
import {
  type Duration,
  CAPACITY,
  DURATIONS,
  endOf,
  excludingId,
  formatDuration,
  formatTime,
  isOvertime,
  isValidStart,
  overtimeStartTimes,
  peakOverlap,
  sharedBlocks,
  sharedStartTimes,
  sharedWith,
  validStartTimes,
} from "@/lib/scheduling";
import {
  type Technician,
  technicianLabel,
  useTechnicians,
} from "@/lib/technicians";
import { useAppointments } from "@/lib/useAppointments";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { useOffDays } from "@/lib/useOffDays";
import { isClosed } from "@/lib/weekly-off";
import { Segmented } from "@/components/ui/Segmented";
import { BusyLabel } from "@/components/ui/Loader";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { Sheet } from "@/components/ui/Sheet";
import { BookingPhotos } from "./BookingPhotos";
import { DatePicker } from "./DatePicker";
import { OptionBones } from "./ScheduleSkeleton";
import { SlotPicker } from "./SlotPicker";
import styles from "./AppointmentSheet.module.css";

export type SheetState =
  /** `alongside` starts a booking in the same time as one already made. */
  | { mode: "create"; date: ISODate; alongside?: Appointment }
  | { mode: "edit"; appointment: Appointment };

interface Props {
  state: SheetState | null;
  today: ISODate;
  /** Latest date that can be booked. */
  maxDate: ISODate;
  onClose: () => void;
  /** Called after a create, edit or cancel with the rows as the database now has them. */
  onSaved: (appointments: Appointment[]) => void;
  /** Start a second booking in this one's time. Hidden when the time is already full. */
  onAddAlongside: (appointment: Appointment) => void;
}

const DURATION_OPTIONS = DURATIONS.map((minutes) => ({
  value: String(minutes),
  label: formatDuration(minutes),
}));

export function AppointmentSheet({
  state,
  today,
  maxDate,
  onClose,
  onSaved,
  onAddAlongside,
}: Props) {
  return (
    <Sheet
      open={state !== null}
      onClose={onClose}
      title={
        state === null
          ? ""
          : state.mode === "edit"
            ? "Appointment"
            : state.alongside
              ? "Add another client"
              : "New appointment"
      }
    >
      {state && (
        <AppointmentForm
          key={
            state.mode === "edit"
              ? state.appointment.id
              : (state.alongside?.id ?? "new")
          }
          state={state}
          today={today}
          maxDate={maxDate}
          onSaved={onSaved}
          onAddAlongside={onAddAlongside}
        />
      )}
    </Sheet>
  );
}

/**
 * A booking carries both halves of "who did it" or neither, because the
 * database refuses a lone id or a lone name. `recorded` is who the booking
 * already names: kept even when the list of technicians has not arrived, so
 * editing a booking never quietly wipes who did it.
 */
function servedFields(
  id: string | null,
  staff: readonly Technician[],
  recorded: { id: string | null; name: string | null } = { id: null, name: null },
): { servedBy: string | null; servedByHandle: string | null } {
  const name =
    id === null
      ? null
      : (staff.find((p) => p.id === id)?.name ??
        (id === recorded.id ? recorded.name : undefined));
  return id === null || name === undefined || name === null
    ? { servedBy: null, servedByHandle: null }
    : { servedBy: id, servedByHandle: name };
}

/** Pick which nail technician did this appointment. */
function DoneBy({
  staff,
  value,
  disabled,
  onChange,
  name,
}: {
  staff: readonly Technician[];
  value: string | null;
  disabled: boolean;
  onChange: (id: string) => void;
  /** Distinguishes the two radio groups when a second client is being booked in. */
  name: string;
}) {
  // Nothing to choose from until the list of people arrives.
  if (staff.length === 0) return null;
  return (
    <div className="field">
      <span>Done by</span>
      <div className={styles.options} role="radiogroup" aria-label={name}>
        {staff.map((person) => (
          <button
            key={person.id}
            type="button"
            role="radio"
            aria-checked={person.id === value}
            className={styles.option}
            onClick={() => onChange(person.id)}
            disabled={disabled}
          >
            <span className={styles.radio} aria-hidden="true" />
            <span className={styles.optionText}>
              <span className={styles.optionLabel}>
                {technicianLabel(person)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The optional extra client booked into the same time, while the form is open. */
interface SecondClient {
  name: string;
  phone: string;
  service: string;
  amount: string;
  /** Who does this one. Null until picked, which shows the signed-in person when they are a technician. */
  servedBy: string | null;
}

const EMPTY_SECOND: SecondClient = {
  name: "",
  phone: "",
  service: "",
  amount: "",
  servedBy: null,
};

type TimeMode = "earliest" | "chosen";

function AppointmentForm({
  state,
  today,
  maxDate,
  onSaved,
  onAddAlongside,
}: Omit<Props, "onClose" | "state"> & { state: SheetState }) {
  const editing = state.mode === "edit" ? state.appointment : null;
  // The booking this one is being added next to, when the form was opened from it.
  const joining = state.mode === "create" ? (state.alongside ?? null) : null;
  const me = useCurrentUser();
  const technicians = useTechnicians();
  const { offDates } = useOffDays();
  // Someone taken off the list keeps the bookings they did: an old booking still
  // offers whoever it records, so saving it never quietly clears them.
  const recordedId = editing?.servedBy ?? null;
  const recordedName = editing?.servedByHandle ?? null;
  const staff = useMemo(
    () =>
      recordedId &&
      recordedName &&
      technicians.length > 0 &&
      !technicians.some((p) => p.id === recordedId)
        ? [...technicians, { id: recordedId, name: recordedName }]
        : technicians,
    [technicians, recordedId, recordedName],
  );
  const creator = editing ? addedBy(editing, me.id) : null;
  const tomorrow = addDays(today, 1);
  const initialDate =
    state.mode === "create"
      ? (joining?.date ?? state.date)
      : state.appointment.date;

  const [clientName, setClientName] = useState(editing?.clientName ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [serviceName, setServiceName] = useState(editing?.serviceName ?? "");
  const [amount, setAmount] = useState(
    editing?.amountInr === null || editing?.amountInr === undefined
      ? ""
      : String(editing.amountInr),
  );
  // Who did the appointment. A new booking starts on the signed-in user when they
  // are a technician, on nobody otherwise; an old booking made before this field
  // existed starts on nobody until someone says.
  const [servedBy, setServedBy] = useState<string | null>(
    editing?.servedBy ?? null,
  );
  const [date, setDate] = useState<ISODate>(initialDate);
  // Most bookings are for today or tomorrow; any other day goes through the calendar picker.
  const [customDate, setCustomDate] = useState(
    initialDate !== today && initialDate !== tomorrow,
  );
  const dateMode: "today" | "tomorrow" | "custom" = customDate
    ? "custom"
    : date === today
      ? "today"
      : "tomorrow";
  // No default length for a new booking: times only appear once the length is known.
  const [duration, setDuration] = useState<Duration | null>(
    editing?.durationMinutes ?? joining?.durationMinutes ?? null,
  );
  // "earliest" follows availability; "chosen" keeps the picked time while it still fits.
  const [timeMode, setTimeMode] = useState<TimeMode>(
    editing || joining ? "chosen" : "earliest",
  );
  const [chosenStart, setChosenStart] = useState<number | null>(
    editing?.start ?? joining?.start ?? null,
  );
  // A second client booked into the same time, filled in before saving.
  const [second, setSecond] = useState<SecondClient | null>(null);
  // Overtime lets a booking run past 8 PM. Availability maths elsewhere ignores such bookings.
  const [overtime, setOvertime] = useState(
    editing ? isOvertime(toSlot(editing)) : false,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Blocks a second tap while a save or delete is already in flight.
  const busy = useRef(false);

  const meTechnician = staff.some((p) => p.id === me.id) ? me.id : null;
  const person = editing ? servedBy : (servedBy ?? meTechnician);
  const secondPerson =
    second === null ? null : (second.servedBy ?? meTechnician);

  // A day marked as the weekly off can still be booked; the form only says so.
  const offDay = (day: ISODate) => isClosed(day, today, offDates);

  // A booking older than yesterday, or already cancelled, is a closed record.
  // Admins are not held to the age limit.
  const locked = editing !== null && !isEditable(editing, today, me.isAdmin);
  const openByAdmin =
    editing !== null && isOpenByAdmin(editing, today, me.isAdmin);
  const frozen = saving || locked;

  // Live bookings for the chosen date. Realtime keeps this current while the sheet is open.
  const availability = useAppointments(date, date);
  const others = useMemo(
    () => excludingId(availability.appointments.map(toSlot), editing?.id),
    [availability.appointments, editing?.id],
  );
  // Times nobody has booked. "Earliest available" only ever comes from here.
  const freeStarts = useMemo(
    () =>
      duration === null
        ? []
        : overtime
          ? overtimeStartTimes(others, duration)
          : validStartTimes(others, duration),
    [others, duration, overtime],
  );
  // Times that already hold one client and can take one more. Never offered
  // during overtime, nor while two clients are being booked in together.
  const sharedStarts = useMemo(
    () =>
      duration === null || overtime || second !== null
        ? []
        : sharedStartTimes(others, duration),
    [others, duration, overtime, second],
  );
  // Each busy stretch is one choice in the picker, however many quarter hours it spans.
  const shared = useMemo(
    () =>
      duration === null ? [] : sharedBlocks(others, sharedStarts, duration),
    [others, sharedStarts, duration],
  );
  const ready = !availability.loading && !availability.error;

  const chosenStillFits =
    chosenStart !== null &&
    (freeStarts.includes(chosenStart) || sharedStarts.includes(chosenStart));
  const effectiveMode: TimeMode =
    (timeMode === "chosen" && chosenStillFits) || freeStarts.length === 0
      ? "chosen"
      : "earliest";
  const start =
    !ready || duration === null
      ? null
      : effectiveMode === "chosen"
        ? chosenStillFits
          ? chosenStart
          : null
        : (freeStarts[0] ?? null);

  // True when the time picked already belongs to someone else.
  const sharing = start !== null && sharedStarts.includes(start);
  const sharingNames = useMemo(
    () =>
      start === null || duration === null
        ? ""
        : sharedWith(others, { start, end: endOf(start, duration) })
            .map((slot) => slot.appointment.clientName)
            .join(", "),
    [others, start, duration],
  );
  // Room for one more in this booking's own time, so the edit view can offer it.
  const roomAlongside =
    editing !== null && peakOverlap(others, toSlot(editing)) < CAPACITY - 1;

  const canSave =
    ready &&
    !frozen &&
    duration !== null &&
    clientName.trim().length > 0 &&
    isValidPhone(phone) &&
    (second === null ||
      (second.name.trim().length > 0 && isValidPhone(second.phone))) &&
    isISODate(date) &&
    date <= maxDate &&
    start !== null &&
    isValidStart(others, start, duration, { overtime, alongside: sharing });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave || start === null || duration === null || busy.current) return;
    const when = { date, start, durationMinutes: duration };
    const input: AppointmentInput = {
      clientName,
      ...when,
      serviceName: serviceName.trim() || null,
      phone: phone.trim() || null,
      amountInr: parseInr(amount),
      ...servedFields(person, staff, { id: recordedId, name: recordedName }),
    };
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      const result = editing
        ? await updateAppointment(availability.supabase, editing.id, input)
        : second
          ? await createAppointments(availability.supabase, [
              input,
              {
                clientName: second.name,
                ...when,
                serviceName: second.service.trim() || null,
                phone: second.phone.trim() || null,
                amountInr: parseInr(second.amount),
                ...servedFields(secondPerson, staff),
              },
            ])
          : await createAppointment(availability.supabase, input);
      if (!result.ok) {
        setMessage(result.message);
        if (result.kind === "conflict") availability.refresh();
        return;
      }
      onSaved(
        "appointments" in result ? result.appointments : [result.appointment],
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function cancel() {
    if (!editing || busy.current) return;
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      const result = await cancelAppointment(availability.supabase, editing.id);
      if (!result.ok) {
        setMessage(result.message);
        setConfirmingCancel(false);
        return;
      }
      onSaved([result.appointment]);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const range = (t: number) =>
    duration === null
      ? ""
      : `${formatTime(t)} – ${formatTime(endOf(t, duration))}`;

  // A new day is a new context: forget any hand-picked time.
  function chooseDate(next: ISODate, custom: boolean) {
    setDate(next);
    setCustomDate(custom);
    setTimeMode("earliest");
    setChosenStart(null);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.fields}>
        {creator && <p className={styles.addedBy}>Added by {creator}</p>}
        <label className="field">
          <span>Client</span>
          <input
            className="input"
            type="text"
            name="client"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={80}
            required
            placeholder="Name"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            disabled={frozen}
          />
        </label>

        <label className="field">
          <span>
            Phone <span className={styles.optional}>optional</span>
          </span>
          <input
            className="input tnum"
            type="tel"
            name="phone"
            inputMode="tel"
            autoComplete="off"
            maxLength={20}
            placeholder="e.g. 98765 43210"
            value={phone}
            onChange={(e) => setPhone(cleanPhone(e.target.value))}
            disabled={frozen}
          />
          {!isValidPhone(phone) && (
            <span className="error">That number looks too short.</span>
          )}
        </label>

        <div className="field">
          <span>Date</span>
          <div className={styles.options} role="radiogroup" aria-label="Date">
            <button
              type="button"
              role="radio"
              aria-checked={dateMode === "today"}
              className={styles.option}
              onClick={() => chooseDate(today, false)}
              disabled={frozen}
            >
              <span className={styles.radio} aria-hidden="true" />
              <span className={styles.optionText}>
                <span className={styles.optionLabel}>Today</span>
                <span className={styles.optionValue}>
                  {offDay(today) ? "Weekly off · " : ""}
                  {formatFull(today)}
                </span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={dateMode === "tomorrow"}
              className={styles.option}
              onClick={() => chooseDate(tomorrow, false)}
              disabled={frozen}
            >
              <span className={styles.radio} aria-hidden="true" />
              <span className={styles.optionText}>
                <span className={styles.optionLabel}>Tomorrow</span>
                <span className={styles.optionValue}>
                  {offDay(tomorrow) ? "Weekly off · " : ""}
                  {formatFull(tomorrow)}
                </span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={dateMode === "custom"}
              className={styles.option}
              onClick={() => setDatePickerOpen(true)}
              disabled={frozen}
            >
              <span className={styles.radio} aria-hidden="true" />
              <span className={styles.optionText}>
                <span className={styles.optionLabel}>Choose a date</span>
                {dateMode === "custom" && (
                  <span className={styles.optionValue}>{formatFull(date)}</span>
                )}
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
          </div>
          {offDay(date) && (
            <p className={styles.offNote}>This day is marked as weekly off.</p>
          )}
        </div>

        <div className="field">
          <span>Duration</span>
          <Segmented
            label="Duration"
            value={duration === null ? "" : String(duration)}
            options={DURATION_OPTIONS}
            onChange={(value) => setDuration(Number(value) as Duration)}
            disabled={frozen}
          />
        </div>

        <div className="field">
          <span>
            Start time
            {overtime && (
              <span className={styles.overtimeTag}>Overtime · after 8 PM</span>
            )}
          </span>
          {duration === null ? (
            <p className={styles.waiting}>
              Choose a duration to see available times.
            </p>
          ) : availability.error ? (
            <p className="error">Couldn&apos;t check availability.</p>
          ) : !ready ? (
            <OptionBones />
          ) : freeStarts.length === 0 && sharedStarts.length === 0 ? (
            <p className={styles.none}>
              No {overtime ? "overtime slots" : "availability"} for{" "}
              {formatDuration(duration)} on this day.
            </p>
          ) : (
            <div
              className={styles.options}
              role="radiogroup"
              aria-label="Start time"
            >
              {freeStarts.length > 0 && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={effectiveMode === "earliest"}
                  className={styles.option}
                  onClick={() => setTimeMode("earliest")}
                  disabled={frozen}
                >
                  <span className={styles.radio} aria-hidden="true" />
                  <span className={styles.optionText}>
                    <span className={styles.optionLabel}>
                      Earliest available
                    </span>
                    <span className={`tnum ${styles.optionValue}`}>
                      {range(freeStarts[0])}
                    </span>
                  </span>
                </button>
              )}
              <button
                type="button"
                role="radio"
                aria-checked={effectiveMode === "chosen"}
                className={styles.option}
                onClick={() => setPickerOpen(true)}
                disabled={frozen}
              >
                <span className={styles.radio} aria-hidden="true" />
                <span className={styles.optionText}>
                  <span className={styles.optionLabel}>Choose a time</span>
                  <span
                    className={`tnum ${styles.optionValue} ${effectiveMode === "chosen" ? "" : styles.optionMuted}`}
                  >
                    {effectiveMode === "chosen" && start !== null
                      ? range(start)
                      : `${freeStarts.length + shared.length} ${freeStarts.length + shared.length === 1 ? "time" : "times"} available`}
                  </span>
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
            </div>
          )}
          {sharing && sharingNames && (
            <p className={styles.sharedNote}>
              Booking with {sharingNames} at the same time.
            </p>
          )}
          {duration !== null && !sharing && (
            <button
              type="button"
              className={styles.overtimeLink}
              onClick={() => {
                setOvertime((on) => !on);
                setTimeMode("earliest");
                setChosenStart(null);
              }}
              disabled={frozen}
            >
              {overtime ? "Back to regular hours" : "Overtime booking"}
            </button>
          )}
        </div>

        <label className="field">
          <span>
            Service <span className={styles.optional}>optional</span>
          </span>
          <input
            className="input"
            type="text"
            name="service"
            autoComplete="off"
            maxLength={80}
            placeholder="e.g. Gel manicure"
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            disabled={frozen}
          />
        </label>

        <DoneBy
          staff={staff}
          value={person}
          disabled={frozen}
          onChange={setServedBy}
          name="Done by"
        />

        <label className="field">
          <span>
            Cost <span className={styles.optional}>optional</span>
          </span>
          <span className={styles.money}>
            <span className={styles.rupee} aria-hidden="true">
              ₹
            </span>
            <input
              className={`input tnum ${styles.moneyInput}`}
              type="text"
              name="amount"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(e) =>
                setAmount(e.target.value.replace(/[^\d]/g, "").slice(0, 7))
              }
              disabled={frozen}
            />
          </span>
        </label>

        {state.mode === "create" &&
          joining === null &&
          !sharing &&
          (second === null ? (
            <button
              type="button"
              className={styles.anotherLink}
              onClick={() => setSecond(EMPTY_SECOND)}
              disabled={frozen}
            >
              Add another client
            </button>
          ) : (
            <div className={styles.another}>
              <div className={styles.anotherHead}>
                <span className={styles.anotherTitle}>
                  Second client · same time
                </span>
                <button
                  type="button"
                  className={styles.anotherRemove}
                  onClick={() => setSecond(null)}
                  disabled={frozen}
                >
                  Remove
                </button>
              </div>

              <label className="field">
                <span>Client</span>
                <input
                  className="input"
                  type="text"
                  name="client2"
                  autoComplete="off"
                  autoCapitalize="words"
                  maxLength={80}
                  required
                  placeholder="Name"
                  value={second.name}
                  onChange={(e) =>
                    setSecond({ ...second, name: e.target.value })
                  }
                  disabled={frozen}
                />
              </label>

              <label className="field">
                <span>
                  Phone <span className={styles.optional}>optional</span>
                </span>
                <input
                  className="input tnum"
                  type="tel"
                  name="phone2"
                  inputMode="tel"
                  autoComplete="off"
                  maxLength={20}
                  placeholder="e.g. 98765 43210"
                  value={second.phone}
                  onChange={(e) =>
                    setSecond({ ...second, phone: cleanPhone(e.target.value) })
                  }
                  disabled={frozen}
                />
                {!isValidPhone(second.phone) && (
                  <span className="error">That number looks too short.</span>
                )}
              </label>

              <label className="field">
                <span>
                  Service <span className={styles.optional}>optional</span>
                </span>
                <input
                  className="input"
                  type="text"
                  name="service2"
                  autoComplete="off"
                  maxLength={80}
                  placeholder="e.g. Gel manicure"
                  value={second.service}
                  onChange={(e) =>
                    setSecond({ ...second, service: e.target.value })
                  }
                  disabled={frozen}
                />
              </label>

              <DoneBy
                staff={staff}
                value={secondPerson}
                disabled={frozen}
                onChange={(id) => setSecond({ ...second, servedBy: id })}
                name="Done by, second client"
              />

              <label className="field">
                <span>
                  Cost <span className={styles.optional}>optional</span>
                </span>
                <span className={styles.money}>
                  <span className={styles.rupee} aria-hidden="true">
                    ₹
                  </span>
                  <input
                    className={`input tnum ${styles.moneyInput}`}
                    type="text"
                    name="amount2"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    value={second.amount}
                    onChange={(e) =>
                      setSecond({
                        ...second,
                        amount: e.target.value
                          .replace(/[^\d]/g, "")
                          .slice(0, 7),
                      })
                    }
                    disabled={frozen}
                  />
                </span>
              </label>
            </div>
          ))}

        {editing && (
          <BookingPhotos
            supabase={availability.supabase}
            appointmentId={editing.id}
            readOnly={editing.cancelledAt !== null}
          />
        )}
      </div>

      <div className={styles.footer}>
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}

        {openByAdmin && (
          <p className={styles.adminNote}>
            You can change this because you&apos;re the boss.
          </p>
        )}

        {locked ? (
          <p className={styles.locked}>
            {editing?.cancelledAt
              ? "This booking was cancelled. It stays on record."
              : "Bookings can only be changed up to a day after they happened."}
          </p>
        ) : (
          <>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={!canSave && !saving}
            >
              <BusyLabel busy={saving}>
                {editing
                  ? "Save changes"
                  : second
                    ? "Book 2 appointments"
                    : "Book appointment"}
              </BusyLabel>
            </button>

            {editing && roomAlongside && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => onAddAlongside(editing)}
                disabled={frozen}
              >
                Add another client
              </button>
            )}

            {editing && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setConfirmingCancel(true)}
                disabled={frozen}
              >
                Cancel booking
              </button>
            )}
          </>
        )}
      </div>

      {editing && (
        <ConfirmSheet
          open={confirmingCancel}
          title="Cancel this booking?"
          detail={`${editing.clientName} · ${formatFull(editing.date)} · ${formatTime(editing.start)}`}
          confirmLabel="Cancel booking"
          busy={saving}
          onConfirm={cancel}
          onClose={() => setConfirmingCancel(false)}
        />
      )}

      <DatePicker
        open={datePickerOpen}
        value={date}
        today={today}
        maxDate={maxDate}
        isOff={offDay}
        onPick={(picked) => {
          chooseDate(picked, picked !== today && picked !== tomorrow);
          setDatePickerOpen(false);
        }}
        onClose={() => setDatePickerOpen(false)}
      />

      {duration !== null && (
        <SlotPicker
          open={pickerOpen}
          date={date}
          duration={duration}
          slots={freeStarts}
          shared={shared}
          overtime={overtime}
          selected={start}
          onPick={(picked) => {
            setChosenStart(picked);
            setTimeMode("chosen");
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </form>
  );
}
