/**
 * Photos on a booking: shrinking one on the phone, and the rules about how many
 * there may be and how big.
 *
 * Supabase's free plan gives 1 GB of files. Every limit below keeps the photos
 * inside that, and the database enforces each one again: two per booking, JPEG
 * only, and small enough that a thousand appointments still fit comfortably.
 *
 * Decoding goes through a plain image element rather than `createImageBitmap`,
 * which is only partly supported on older iPhones. An image element also turns a
 * photo the right way up on its own using the orientation the camera recorded,
 * so there is no rotation code here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const BUCKET = "booking-photos";
export const TABLE = "booking_photos";

/** How many photos one booking may hold. The database counts to the same number. */
export const PHOTO_LIMIT = 2;

/** The bucket refuses anything larger, so nothing here may aim higher. */
export const MAX_BYTES = 512_000;

/** What shrinking aims for. Well under the ceiling, with room for a busy picture. */
const TARGET_BYTES = 300_000;

/** Long enough to see the work on any phone, short enough to stay small. */
const MAX_EDGE = 1280;

/** Tried in order until the picture comes in under target. */
const QUALITIES = [0.72, 0.6, 0.48, 0.38];

export const MIME = "image/jpeg";

export interface BookingPhoto {
  id: string;
  appointmentId: string;
  path: string;
  bytes: number;
  createdAt: string;
}

interface PhotoRow {
  id: string;
  appointment_id: string;
  path: string;
  bytes: number;
  created_at: string;
}

function fromRow(row: PhotoRow): BookingPhoto {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    path: row.path,
    bytes: row.bytes,
    createdAt: row.created_at,
  };
}

/** Where a photo sits in the bucket. One folder per booking keeps tidying up simple. */
export function photoPath(appointmentId: string, photoId: string): string {
  return `${appointmentId}/${photoId}.jpg`;
}

/** Room for another one? */
export function hasRoom(photos: readonly BookingPhoto[]): boolean {
  return photos.length < PHOTO_LIMIT;
}

/** "240 KB", "1.1 MB" — only ever shown when something has gone wrong. */
export function formatBytes(bytes: number): string {
  return bytes < 1_000_000
    ? `${Math.round(bytes / 1000)} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export type PhotoResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

const FULL_MESSAGE = `A booking can hold ${PHOTO_LIMIT} photos.`;
const GENERIC_MESSAGE = "Couldn't add that photo. Please try again.";
const NOT_A_PHOTO = "That file isn't a photo.";
const TOO_BIG = "That photo is too big, even shrunk.";

// ---- On the phone -----------------------------------------------------------

function decode(file: File): Promise<{ element: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => resolve({ element, url });
    element.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(NOT_A_PHOTO));
    };
    element.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, MIME, quality));
}

/**
 * The chosen picture (from the gallery or the camera), redrawn small and saved as a JPEG.
 *
 * A recent phone hands over three to five megabytes. This gives back roughly a
 * quarter of a megabyte, which is the difference between the free plan lasting
 * months and lasting years.
 */
export async function shrinkPhoto(file: File): Promise<PhotoResult<Blob>> {
  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    return { ok: false, message: NOT_A_PHOTO };
  }
  const { element, url } = decoded;

  try {
    const longest = Math.max(element.naturalWidth, element.naturalHeight);
    if (longest === 0) return { ok: false, message: NOT_A_PHOTO };

    const scale = Math.min(1, MAX_EDGE / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(element.naturalWidth * scale);
    canvas.height = Math.round(element.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return { ok: false, message: NOT_A_PHOTO };
    context.drawImage(element, 0, 0, canvas.width, canvas.height);

    let smallest: Blob | null = null;
    for (const quality of QUALITIES) {
      const blob = await toBlob(canvas, quality);
      if (!blob) continue;
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= TARGET_BYTES) break;
    }
    canvas.width = 0;
    canvas.height = 0;

    if (!smallest) return { ok: false, message: NOT_A_PHOTO };
    // The bucket would refuse it anyway; say so here rather than after the wait.
    if (smallest.size > MAX_BYTES) return { ok: false, message: TOO_BIG };
    return { ok: true, value: smallest };
  } finally {
    URL.revokeObjectURL(url);
    element.src = "";
  }
}

// ---- Supabase ---------------------------------------------------------------

/** A booking's photos, oldest first. Null when they could not be read. */
export async function fetchPhotos(
  supabase: SupabaseClient,
  appointmentId: string,
): Promise<BookingPhoto[] | null> {
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("appointment_id", appointmentId)
    .order("created_at");
  if (error) return null;
  return ((data ?? []) as PhotoRow[]).map(fromRow);
}

/**
 * Short-lived web addresses for showing photos. The bucket is private, so there
 * is no permanent address to keep anywhere.
 */
export async function signPhotos(
  supabase: SupabaseClient,
  photos: readonly BookingPhoto[],
  seconds = 3600,
): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (photos.length === 0) return links;
  const { data } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(photos.map((photo) => photo.path), seconds);
  for (const entry of data ?? []) {
    const photo = photos.find((p) => p.path === entry.path);
    if (photo && entry.signedUrl) links.set(photo.id, entry.signedUrl);
  }
  return links;
}

/**
 * Sends one shrunk photo up and records it. The file goes first: a file with no
 * row is invisible and gets cleaned up, while a row with no file is a broken
 * picture on screen.
 */
export async function addPhoto(
  supabase: SupabaseClient,
  appointmentId: string,
  blob: Blob,
  existing: readonly BookingPhoto[],
): Promise<PhotoResult<BookingPhoto>> {
  if (!hasRoom(existing)) return { ok: false, message: FULL_MESSAGE };
  if (blob.size > MAX_BYTES) return { ok: false, message: TOO_BIG };

  const id = crypto.randomUUID();
  const path = photoPath(appointmentId, id);

  const upload = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: MIME, upsert: false });
  if (upload.error) return { ok: false, message: GENERIC_MESSAGE };

  const { data, error } = await supabase
    .from(TABLE)
    .insert({ id, appointment_id: appointmentId, path, bytes: blob.size })
    .select()
    .single();

  if (error) {
    // The row was refused, so the file it would have pointed at must not linger
    // and quietly take up room.
    await supabase.storage.from(BUCKET).remove([path]);
    // 23514: the database's own count says this booking is already full.
    return {
      ok: false,
      message: error.code === "23514" ? FULL_MESSAGE : GENERIC_MESSAGE,
    };
  }
  return { ok: true, value: fromRow(data as PhotoRow) };
}

/** Removes the row and the file. A photo is deleted outright, not kept on record. */
export async function removePhoto(
  supabase: SupabaseClient,
  photo: BookingPhoto,
): Promise<PhotoResult<null>> {
  const { error } = await supabase.from(TABLE).delete().eq("id", photo.id);
  if (error) return { ok: false, message: "Couldn't remove that photo." };
  await supabase.storage.from(BUCKET).remove([photo.path]);
  return { ok: true, value: null };
}
