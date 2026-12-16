"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sheet } from "./Sheet";
import styles from "./WhatsNew.module.css";

/**
 * Change this id (and the notes below) to announce the next update. Everyone
 * then sees the new note once; the old one never comes back.
 */
const UPDATE_ID = "2026-10-technicians-off-days";
const SEEN_TABLE = "seen_updates";

const NOTES: { title: string; text: React.ReactNode }[] = [
  {
    title: "Done by",
    text: (
      <>
        Pick who did the nails from the list of names.
      </>
    ),
  },
  {
    title: "Weekly off",
    text: (
      <>
        The boss and managers can mark a day off: open the day and tap{" "}
        <strong>Mark as weekly off</strong> at the bottom. That day can still be
        booked; the form reminds you it&apos;s an off day.
      </>
    ),
  },
  {
    title: "Choosing a time",
    text: (
      <>
        A time that&apos;s already booked now shows once, with who&apos;s there.
        Tap <strong>Other start times</strong> to see more.
      </>
    ),
  },
];

/**
 * A one-time "What's new" sheet, shown on whatever screen the app opens on; no
 * new sign-in needed. It goes for good only when OK is tapped. That is kept per
 * person in the database (so a new phone doesn't show it again) and on the phone
 * (so a lost connection at the moment of OK can't bring it back). Closing it any
 * other way hides it until the app is next opened.
 */
export function WhatsNew() {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  // Per person, so two people sharing the salon's phone each see it once.
  const [localKey, setLocalKey] = useState<string | null>(null);

  const markSeen = useMemo(
    () => () =>
      supabase
        .from(SEEN_TABLE)
        .upsert(
          { update_id: UPDATE_ID },
          { onConflict: "user_id,update_id", ignoreDuplicates: true },
        )
        .then(() => {}),
    [supabase],
  );

  useEffect(() => {
    let stop = false;
    (async () => {
      const { data: auth } = await supabase.auth.getClaims();
      const userId = auth?.claims.sub;
      if (stop || !userId) return;
      const key = `whats-new:${UPDATE_ID}:${userId}`;
      setLocalKey(key);
      // OK was tapped on this phone. If the database never heard about it (no
      // signal at the time), tell it now, and don't show the note again.
      if (readLocal(key)) {
        markSeen();
        return;
      }
      const { data, error } = await supabase
        .from(SEEN_TABLE)
        .select("update_id")
        .eq("update_id", UPDATE_ID)
        .limit(1);
      // If the check fails, stay quiet rather than nag on every open.
      if (!stop && !error && (data ?? []).length === 0) setOpen(true);
    })();
    return () => {
      stop = true;
    };
  }, [supabase, markSeen]);

  function acknowledge() {
    setOpen(false);
    if (localKey) writeLocal(localKey);
    markSeen();
  }

  return (
    <Sheet open={open} onClose={() => setOpen(false)} title="What's new">
      <div className={styles.body}>
        <ul className={styles.notes}>
          {NOTES.map((note) => (
            <li key={note.title} className={styles.note}>
              <span className={styles.noteTitle}>{note.title}</span>
              <span className={styles.noteText}>{note.text}</span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-primary" onClick={acknowledge}>
          OK
        </button>
      </div>
    </Sheet>
  );
}

// Browser storage can be missing or blocked (private mode); then the database
// alone decides.
function readLocal(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "seen";
  } catch {
    return false;
  }
}

function writeLocal(key: string) {
  try {
    window.localStorage.setItem(key, "seen");
  } catch {
    // Nothing to do: the database still records it.
  }
}
