"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/client";

/** The list of salon emails allowed to change a booking of any age. */
export const ADMINS_TABLE = "admins";
/** Emails that may mark a day as the weekly off, without being admins. */
export const MANAGERS_TABLE = "managers";

export interface CurrentUser {
  id: string | null;
  /** The part of the email before the @, e.g. "meera" for meera@example.com. */
  handle: string | null;
  /** Listed in the `admins` table: may change a booking of any age. */
  isAdmin: boolean;
  /** An admin or a manager: may mark a day as the weekly off. */
  canSetOffDays: boolean;
}

const UNKNOWN: CurrentUser = {
  id: null,
  handle: null,
  isAdmin: false,
  canSetOffDays: false,
};

// The last answer, shared, so later screens and sheets know the user immediately
// instead of flashing "@handle" before settling on "you".
let cached: CurrentUser | null = null;
let pending: Promise<CurrentUser> | null = null;

async function resolve(supabase: SupabaseClient): Promise<CurrentUser> {
  const { data } = await supabase.auth.getClaims();
  if (!data) return UNKNOWN;
  const email =
    typeof data.claims.email === "string" ? data.claims.email : null;
  // One row at most from each list, and only ever the signed-in user's own address.
  // Null when the list could not be read (no signal, say): unknown, not "no".
  const listed = async (table: string): Promise<boolean | null> => {
    if (!email) return false;
    const { data: rows, error } = await supabase
      .from(table)
      .select("email")
      .eq("email", email.toLowerCase())
      .limit(1);
    if (error) return null;
    return (rows?.length ?? 0) > 0;
  };
  const [isAdmin, isManager] = await Promise.all([
    listed(ADMINS_TABLE),
    listed(MANAGERS_TABLE),
  ]);
  if (isAdmin === null || isManager === null) return UNKNOWN;
  return {
    id: data.claims.sub ?? null,
    handle: email ? email.split("@")[0] : null,
    isAdmin,
    canSetOffDays: isAdmin || isManager,
  };
}

// Asked again every time a screen or sheet opens, and when the app comes back to
// the front. The last answer only fills the gap while the new one arrives, so
// someone added to the admins list (or a check that failed on a bad signal) is
// put right without closing the app.
function load(supabase: SupabaseClient): Promise<CurrentUser> {
  pending ??= resolve(supabase)
    .catch(() => UNKNOWN)
    .then((user) => {
      pending = null;
      // A failed check never wipes out a good answer from earlier.
      if (user !== UNKNOWN) cached = user;
      return cached ?? UNKNOWN;
    });
  return pending;
}

/** Who is signed in, read from the session already on the device. */
export function useCurrentUser(): CurrentUser {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<CurrentUser>(() => cached ?? UNKNOWN);

  useEffect(() => {
    let stop = false;
    const check = () => {
      load(supabase).then((resolved) => {
        if (!stop) setUser(resolved);
      });
    };
    const onShow = () => {
      if (document.visibilityState === "visible") check();
    };
    check();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [supabase]);

  return user;
}
