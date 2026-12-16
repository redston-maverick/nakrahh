/**
 * Nail shapes and lengths, the way a salon menu lists them.
 *
 * Shape is the outline of the end of the nail. Length is how far the nail runs
 * past the customer's own fingertip, which is what an extension is.
 *
 * None of this touches the photograph outside the nail: a long nail is simply
 * an opaque shape drawn over whatever is behind the finger. It is a fair
 * preview of the shape and colour, not a photograph of the finished hand.
 */

import type { NailLengthId, NailShapeId } from "../types.ts";

/**
 * How wide a nail is across, compared with how long the customer's own nail is.
 *
 * The same for every shape on purpose: the nail bed belongs to the finger, and
 * filing a nail square or almond changes its end, not how wide it sits on the
 * hand. Letting this vary by shape made short round nails come out nearly
 * circular.
 */
const BED = 0.82;

export interface NailShape {
  id: NailShapeId;
  name: string;
  /** Half-width at the very end, as a share of the nail's width. */
  tipWidth: number;
  /** How rounded the end edge is. 0 is cut straight across. */
  tipRound: number;
  cuticleSquareness: number;
  /** How wide the nail is compared with its own length. */
  widthRatio: number;
}

export const SHAPES: readonly NailShape[] = [
  { id: "square", name: "Square", tipWidth: 0.94, tipRound: 0.04, cuticleSquareness: 1, widthRatio: BED },
  { id: "squoval", name: "Squoval", tipWidth: 0.82, tipRound: 0.4, cuticleSquareness: 0.98, widthRatio: BED },
  { id: "round", name: "Round", tipWidth: 0.62, tipRound: 1, cuticleSquareness: 0.94, widthRatio: BED },
  { id: "oval", name: "Oval", tipWidth: 0.42, tipRound: 1, cuticleSquareness: 0.95, widthRatio: BED },
  { id: "almond", name: "Almond", tipWidth: 0.22, tipRound: 0.85, cuticleSquareness: 0.95, widthRatio: BED },
  { id: "coffin", name: "Coffin", tipWidth: 0.5, tipRound: 0.05, cuticleSquareness: 0.98, widthRatio: BED },
  { id: "stiletto", name: "Stiletto", tipWidth: 0.07, tipRound: 0.3, cuticleSquareness: 0.95, widthRatio: BED },
];

export interface NailLength {
  id: NailLengthId;
  name: string;
  /** Multiplies how far the nail reaches past its middle. 1 is their own nail. */
  extend: number;
}

export const LENGTHS: readonly NailLength[] = [
  { id: "natural", name: "Natural", extend: 1 },
  { id: "short", name: "Short", extend: 1.35 },
  { id: "medium", name: "Medium", extend: 1.9 },
  { id: "long", name: "Long", extend: 2.6 },
  { id: "extra", name: "Extra", extend: 3.5 },
];

const SHAPES_BY_ID = new Map(SHAPES.map((shape) => [shape.id, shape]));
const LENGTHS_BY_ID = new Map(LENGTHS.map((length) => [length.id, length]));

export const DEFAULT_SHAPE: NailShapeId = "oval";
export const DEFAULT_LENGTH: NailLengthId = "natural";

export function shapeById(id: NailShapeId): NailShape {
  return SHAPES_BY_ID.get(id) ?? SHAPES[3];
}

export function lengthById(id: NailLengthId): NailLength {
  return LENGTHS_BY_ID.get(id) ?? LENGTHS[0];
}

/** Which shape a nail is wearing, for showing the chosen pill. */
export function shapeOf(tipWidth: number, tipRound: number): NailShapeId {
  let best = SHAPES[3];
  let closest = Infinity;
  for (const shape of SHAPES) {
    const distance = Math.abs(shape.tipWidth - tipWidth) + Math.abs(shape.tipRound - tipRound) * 0.6;
    if (distance < closest) {
      closest = distance;
      best = shape;
    }
  }
  return best.id;
}

/** Which length a nail is wearing. */
export function lengthOfExtend(extend: number): NailLengthId {
  let best = LENGTHS[0];
  let closest = Infinity;
  for (const length of LENGTHS) {
    const distance = Math.abs(length.extend - extend);
    if (distance < closest) {
      closest = distance;
      best = length;
    }
  }
  return best.id;
}
