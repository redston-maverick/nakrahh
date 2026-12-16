"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ISODate } from "./dates";
import { createClient } from "./supabase/client";
import { OFF_DAYS_TABLE } from "./weekly-off";

// One copy per page load, shared by every screen, so marking a day off in one
// place shows everywhere at once.
let cached: ISODate[] | null = null;
const listeners = new Set<(dates: ISODate[]) => void>();

function publish(dates: ISODate[]) {
  cached = [...dates].sort();
  listeners.forEach((notify) => notify(cached!));
}

async function fetchOffDays(supabase: SupabaseClient): Promise<void> {
  const { data, error } = await supabase.from(OFF_DAYS_TABLE).select("date");
  if (error) return; // Keep what we had rather than forget a day off.
  publish(((data ?? []) as { date: ISODate }[]).map((row) => row.date));
}

/** The dates marked as weekly off, and (for admins and managers) a way to mark or clear one. */
export function useOffDays() {
  const supabase = useMemo(() => createClient(), []);
  const [offDates, setOffDates] = useState<ISODate[]>(() => cached ?? []);

  useEffect(() => {
    listeners.add(setOffDates);
    if (cached === null) fetchOffDays(supabase);
    return () => {
      listeners.delete(setOffDates);
    };
  }, [supabase]);

  const refresh = useCallback(() => fetchOffDays(supabase), [supabase]);

  /** Mark (`off` true) or clear one date. False when the database refused. */
  const setOff = useCallback(
    async (date: ISODate, off: boolean): Promise<boolean> => {
      const { error } = off
        ? await supabase
            .from(OFF_DAYS_TABLE)
            .upsert({ date }, { onConflict: "date", ignoreDuplicates: true })
        : await supabase.from(OFF_DAYS_TABLE).delete().eq("date", date);
      if (error) return false;
      const current = cached ?? [];
      publish(
        off
          ? [...new Set([...current, date])]
          : current.filter((d) => d !== date),
      );
      return true;
    },
    [supabase],
  );

  return { offDates, refresh, setOff };
}
