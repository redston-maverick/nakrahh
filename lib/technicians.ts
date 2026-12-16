"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { personLabel } from "./appointments";
import { createClient } from "./supabase/client";

/** The people a booking can be done by. Edited in Supabase, read-only here. */
export const TECHNICIANS_TABLE = "nail_technicians";

export interface Technician {
  /** The account's id for someone who signs in; a made-up one otherwise. */
  id: string;
  /** The name shown, e.g. "Asha" or "Nail staff 2". */
  name: string;
}

// The list barely ever changes, so it is read once per page load and shared.
let cached: Technician[] | null = null;
let pending: Promise<Technician[]> | null = null;

async function resolve(supabase: SupabaseClient): Promise<Technician[]> {
  const { data, error } = await supabase
    .from(TECHNICIANS_TABLE)
    .select("id, name")
    .order("name");
  if (error) {
    pending = null; // A failed read must not be remembered as "nobody works here".
    return [];
  }
  return (data ?? []) as Technician[];
}

function load(supabase: SupabaseClient): Promise<Technician[]> {
  if (cached) return Promise.resolve(cached);
  pending ??= resolve(supabase).then((people) => {
    if (people.length > 0) cached = people;
    return people;
  });
  return pending;
}

/** The nail technicians. Empty until the list arrives. */
export function useTechnicians(): Technician[] {
  const supabase = useMemo(() => createClient(), []);
  const [people, setPeople] = useState<Technician[]>(() => cached ?? []);

  useEffect(() => {
    let stop = false;
    load(supabase).then((resolved) => {
      if (!stop) setPeople(resolved);
    });
    return () => {
      stop = true;
    };
  }, [supabase]);

  return people;
}

/** The technician's name as the app shows it. */
export function technicianLabel(person: Technician): string {
  return personLabel(person.name);
}
