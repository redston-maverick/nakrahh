"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { RealtimeChannel, RealtimePostgresChangesPayload, SupabaseClient } from "@supabase/supabase-js";
import type { ISODate } from "./dates";
import { type Appointment, type AppointmentRow, TABLE, fromRow, sortAppointments } from "./appointments";
import { createClient } from "./supabase/client";

type ChangePayload = RealtimePostgresChangesPayload<AppointmentRow>;
type Listener = (payload: ChangePayload) => void;

// One Realtime channel per browser, shared by every mounted hook, opened on the
// first subscriber and closed after the last one leaves. No duplicate subscriptions.
const listeners = new Set<Listener>();
let channel: RealtimeChannel | null = null;
const TOPIC_PREFIX = "appointments-";

function subscribeToChanges(supabase: SupabaseClient, listener: Listener): () => void {
  listeners.add(listener);
  if (!channel) {
    // A hot reload in development can leave an older, already-subscribed channel on
    // the shared client. Drop any such leftovers so a topic is never reused.
    for (const stale of supabase.getChannels()) {
      if (stale.topic.startsWith(`realtime:${TOPIC_PREFIX}`)) supabase.removeChannel(stale);
    }
    channel = supabase
      .channel(`${TOPIC_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: TABLE }, (payload: ChangePayload) => {
        listeners.forEach((notify) => notify(payload));
      })
      .subscribe();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && channel) {
      supabase.removeChannel(channel);
      channel = null;
    }
  };
}

/**
 * Appointments between two dates (inclusive), kept current by Supabase Realtime.
 * Rows are cached by id across range changes so moving between views feels instant.
 */
export function useAppointments(start: ISODate, end: ISODate) {
  const supabase = useMemo(() => createClient(), []);
  const [byId, setById] = useState<Map<string, Appointment>>(() => new Map());
  const [loaded, setLoaded] = useState<{ start: ISODate; end: ISODate } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from(TABLE)
      .select("*")
      .gte("date", start)
      .lte("date", end)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError("Couldn't load appointments.");
          return;
        }
        setError(null);
        setById((previous) => {
          const next = new Map(previous);
          for (const [id, appointment] of previous) {
            if (appointment.date >= start && appointment.date <= end) next.delete(id);
          }
          for (const row of (data ?? []) as AppointmentRow[]) next.set(row.id, fromRow(row));
          return next;
        });
        setLoaded({ start, end });
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, start, end, version]);

  useEffect(
    () =>
      subscribeToChanges(supabase, (payload) => {
        setById((previous) => {
          const next = new Map(previous);
          if (payload.eventType === "DELETE") {
            if (payload.old.id) next.delete(payload.old.id);
          } else {
            next.set(payload.new.id, fromRow(payload.new));
          }
          return next;
        });
      }),
    [supabase],
  );

  /** Merge a row we just wrote so the UI updates before Realtime echoes it back. */
  const apply = useCallback((appointment: Appointment) => {
    setById((previous) => new Map(previous).set(appointment.id, appointment));
  }, []);

  const remove = useCallback((id: string) => {
    setById((previous) => {
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
  }, []);

  const inRange = useMemo(
    () => sortAppointments([...byId.values()].filter((a) => a.date >= start && a.date <= end)),
    [byId, start, end],
  );
  /** Live bookings only: these occupy time and feed every availability rule. */
  const appointments = useMemo(() => inRange.filter((a) => a.cancelledAt === null), [inRange]);
  /** Cancelled bookings in the range, kept for the record. */
  const cancelled = useMemo(() => inRange.filter((a) => a.cancelledAt !== null), [inRange]);

  const loading = !(loaded && loaded.start <= start && loaded.end >= end) && !error;

  return { supabase, appointments, cancelled, loading, error, refresh, apply, remove };
}
