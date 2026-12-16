"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type BookingPhoto,
  PHOTO_LIMIT,
  addPhoto,
  fetchPhotos,
  hasRoom,
  removePhoto,
  shrinkPhoto,
  signPhotos,
} from "@/lib/photos";
import { Spinner } from "@/components/ui/Loader";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { Bone, SkeletonRegion } from "@/components/ui/Skeleton";
import styles from "./BookingPhotos.module.css";

interface Props {
  supabase: SupabaseClient;
  appointmentId: string;
  /** A cancelled booking is a closed record: its photos can be looked at, not changed. */
  readOnly?: boolean;
}

/**
 * Up to two pictures of the work. The phone asks where from: its gallery or a
 * new photo with the camera (no `capture`, which would force the camera).
 *
 * Available on a booking of any age: the natural moment to photograph a set of
 * nails is after they are done, which is often after the booking has closed to
 * rescheduling.
 */
export function BookingPhotos({ supabase, appointmentId, readOnly }: Props) {
  const [photos, setPhotos] = useState<BookingPhoto[] | null>(null);
  const [links, setLinks] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<BookingPhoto | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const working = useRef(false);

  useEffect(() => {
    let stop = false;
    fetchPhotos(supabase, appointmentId).then(async (list) => {
      if (stop || list === null) {
        if (!stop) setPhotos([]);
        return;
      }
      const signed = await signPhotos(supabase, list);
      if (stop) return;
      setPhotos(list);
      setLinks(signed);
    });
    return () => {
      stop = true;
    };
  }, [supabase, appointmentId]);

  async function choose(file: File | undefined) {
    if (!file || photos === null || working.current) return;
    working.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const shrunk = await shrinkPhoto(file);
      if (!shrunk.ok) {
        setMessage(shrunk.message);
        return;
      }
      const saved = await addPhoto(supabase, appointmentId, shrunk.value, photos);
      if (!saved.ok) {
        setMessage(saved.message);
        return;
      }
      const next = [...photos, saved.value];
      setPhotos(next);
      setLinks(await signPhotos(supabase, next));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!toRemove || photos === null || working.current) return;
    working.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const gone = await removePhoto(supabase, toRemove);
      if (!gone.ok) {
        setMessage(gone.message);
        return;
      }
      setPhotos(photos.filter((p) => p.id !== toRemove.id));
      setToRemove(null);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  if (photos === null) {
    return (
      <div className="field">
        <span>Photos</span>
        <SkeletonRegion label="Loading photos" className={styles.grid}>
          <Bone w="100%" h={104} r={12} />
          <Bone w="100%" h={104} r={12} />
        </SkeletonRegion>
      </div>
    );
  }

  if (readOnly && photos.length === 0) return null;

  return (
    <div className="field">
      <span>
        Photos{" "}
        {!readOnly && (
          <span className={styles.count}>
            {photos.length} of {PHOTO_LIMIT}
          </span>
        )}
      </span>

      <div className={styles.grid}>
        {photos.map((photo) => (
          <div key={photo.id} className={styles.tile}>
            {links.get(photo.id) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.image}
                src={links.get(photo.id)}
                alt="Work from this booking"
              />
            ) : (
              <span className={styles.missing} aria-hidden="true" />
            )}
            {!readOnly && (
              <button
                type="button"
                className={styles.remove}
                onClick={() => setToRemove(photo)}
                disabled={busy}
                aria-label="Remove photo"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </div>
        ))}

        {!readOnly && hasRoom(photos) && (
          <button
            type="button"
            className={styles.add}
            onClick={() => picker.current?.click()}
            disabled={busy}
          >
            {busy ? (
              <Spinner size={22} />
            ) : (
              <>
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
                  <circle cx="9" cy="10" r="1.6" />
                  <path d="M20.5 16l-4.8-4.8L6 19.5" />
                </svg>
                Add photo
              </>
            )}
          </button>
        )}
      </div>

      {message && <span className="error">{message}</span>}

      <input
        ref={picker}
        className={styles.input}
        type="file"
        accept="image/*"
        tabIndex={-1}
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      <ConfirmSheet
        open={toRemove !== null}
        title="Remove this photo?"
        detail="It is deleted for good, not kept on record."
        confirmLabel="Remove photo"
        busy={busy}
        onConfirm={confirmRemove}
        onClose={() => setToRemove(null)}
      />
    </div>
  );
}
