/**
 * Saying what the customer chose, in words anyone would use.
 *
 * This is what gets read out to the technician, so it never mentions settings,
 * ids or anything a person would not say out loud.
 */

import { colorById, designById, finishById, lengthById, shapeById } from "./catalog/index.ts";
import { lengthIdOf, shapeIdOf } from "./geometry.ts";
import { mainStyle } from "./nail-state.ts";
import type { NailGeometry, NailId, NailStyle, Nails } from "./types.ts";

/** How you would refer to each nail in conversation. */
const FINGER_PHRASES: Record<NailId, string> = {
  thumb: "thumb",
  index: "index finger",
  middle: "middle finger",
  ring: "ring finger",
  pinky: "little finger",
};

/** "Cherry Red · Chrome · French". The design is left off when there isn't one. */
export function describeStyle(style: NailStyle): string {
  const parts = [colorById(style.colorId).name, finishById(style.finishId).name];
  if (style.designId !== "solid") parts.push(designById(style.designId).name);
  return parts.join(" · ");
}

function listPhrases(ids: readonly NailId[]): string {
  const phrases = ids.map((id) => FINGER_PHRASES[id]);
  if (phrases.length === 1) return phrases[0];
  return `${phrases.slice(0, -1).join(", ")} and ${phrases[phrases.length - 1]}`;
}

/** "Accent on the ring finger", or nothing at all when every nail matches. */
export function describeAccents(accents: readonly NailId[]): string | null {
  if (accents.length === 0) return null;
  const word = accents.length === 1 ? "Accent" : "Accents";
  return `${word} on the ${listPhrases(accents)}`;
}

/** "Long stiletto", or just "Almond" when it is the customer's own length. */
export function describeShape(geometry: NailGeometry): string {
  const shape = shapeById(shapeIdOf(geometry)).name;
  const length = lengthIdOf(geometry);
  return length === "natural" ? shape : `${lengthById(length).name} ${shape.toLowerCase()}`;
}

export interface LookSummary {
  headline: string;
  shape: string;
  accent: string | null;
}

/** The lines shown under the finished picture, for reading out to the technician. */
export function describeLook(nails: Nails): LookSummary {
  const { style, accents } = mainStyle(nails);
  return {
    headline: describeStyle(style),
    shape: describeShape(nails.middle.geometry),
    accent: describeAccents(accents),
  };
}

/** A filename someone can find again in their photos. */
export function exportFileName(nails: Nails, now = new Date()): string {
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `Nakrahh nails ${stamp}.jpg`;
}
