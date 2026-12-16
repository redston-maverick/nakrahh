/**
 * The five nails, and the small set of moves that may change them.
 *
 * Every function here returns new objects for what changed and hands back the
 * very same object for what did not. That is not a performance trick: it is how
 * "editing one nail cannot touch another" is guaranteed rather than hoped for,
 * and the tests assert it by reference.
 */

import {
  NAIL_IDS,
  type Nail,
  type NailGeometry,
  type NailId,
  type NailLengthId,
  type NailShapeId,
  type NailStyle,
  type Nails,
} from "./types.ts";
import { setLength, setShape, setSizeFactor, turnBy } from "./geometry.ts";
import { DEFAULT_SHAPE, shapeById } from "./catalog/shapes.ts";

/**
 * Where each nail was put to begin with, either the sensible guess or whatever
 * the hand detector found. Sizing is measured against this, and Reset returns to
 * it, so resetting a detected nail goes back to the detected spot rather than
 * throwing that work away.
 */
export type StartingPoints = Record<NailId, NailGeometry>;

/** Where each nail starts before anyone has touched it, as a share of the photo. */
interface Seed {
  x: number;
  y: number;
  /** Degrees clockwise from pointing straight up. */
  tilt: number;
  /** Multiplies the base nail size. */
  scale: number;
}

/**
 * A hand held up with the fingers roughly upright and the thumb off to one side.
 * It only has to be close enough that a customer drags rather than builds.
 */
const SEEDS: Record<NailId, Seed> = {
  thumb: { x: 0.17, y: 0.63, tilt: -52, scale: 1.25 },
  index: { x: 0.36, y: 0.33, tilt: -11, scale: 1.05 },
  middle: { x: 0.53, y: 0.27, tilt: 0, scale: 1.1 },
  ring: { x: 0.68, y: 0.32, tilt: 11, scale: 1 },
  pinky: { x: 0.81, y: 0.44, tilt: 23, scale: 0.78 },
};

const BASE_HALF_LENGTH = 0.037;

export function defaultGeometryFor(id: NailId, width: number, height: number): NailGeometry {
  const seed = SEEDS[id];
  const base = Math.min(width, height);
  const shape = shapeById(DEFAULT_SHAPE);
  const half = BASE_HALF_LENGTH * base * seed.scale;
  return {
    cx: seed.x * width,
    cy: seed.y * height,
    angle: (seed.tilt * Math.PI) / 180,
    halfWidth: half * shape.widthRatio,
    lenCuticle: half,
    lenTip: half,
    extend: 1,
    tipWidth: shape.tipWidth,
    tipRound: shape.tipRound,
    cuticleCurve: shape.cuticleSquareness,
  };
}

/** The starting points for a fresh photo, before the detector has said anything. */
export function defaultStartingPoints(width: number, height: number): StartingPoints {
  return {
    thumb: defaultGeometryFor("thumb", width, height),
    index: defaultGeometryFor("index", width, height),
    middle: defaultGeometryFor("middle", width, height),
    ring: defaultGeometryFor("ring", width, height),
    pinky: defaultGeometryFor("pinky", width, height),
  };
}

/** Bare glossy nails in a soft nude: a believable starting point, not a statement. */
export function defaultStyle(): NailStyle {
  return {
    colorId: "milky-nude",
    finishId: "glossy",
    designId: "solid",
    designParams: { kind: "solid", inkColorId: "milk-white", accentColorId: "gold", amount: 0.5 },
    decorations: [],
  };
}

export function defaultNails(width: number, height: number): Nails {
  const style = defaultStyle();
  return {
    thumb: { geometry: defaultGeometryFor("thumb", width, height), style },
    index: { geometry: defaultGeometryFor("index", width, height), style },
    middle: { geometry: defaultGeometryFor("middle", width, height), style },
    ring: { geometry: defaultGeometryFor("ring", width, height), style },
    pinky: { geometry: defaultGeometryFor("pinky", width, height), style },
  };
}

/** Move or reshape one nail. The other four come back untouched. */
export function updateGeometry(nails: Nails, id: NailId, geometry: NailGeometry): Nails {
  return { ...nails, [id]: { geometry, style: nails[id].style } };
}

/**
 * Change how the nails look.
 *
 * `target` of null means "all five", which is the normal case; naming one nail
 * is what makes an accent nail. Either way geometry is carried over untouched,
 * so a colour tap can never move anything.
 */
export function setStyle(
  nails: Nails,
  target: NailId | null,
  patch: Partial<NailStyle>,
): Nails {
  if (target !== null) {
    const current = nails[target];
    return { ...nails, [target]: { geometry: current.geometry, style: { ...current.style, ...patch } } };
  }
  const next = {} as Nails;
  for (const id of NAIL_IDS) {
    next[id] = { geometry: nails[id].geometry, style: { ...nails[id].style, ...patch } };
  }
  return next;
}

/** Put one nail's look onto all five. The "Apply to all" button. */
export function applyToAll(nails: Nails, from: NailId): Nails {
  const style = nails[from].style;
  const next = {} as Nails;
  for (const id of NAIL_IDS) next[id] = { geometry: nails[id].geometry, style };
  return next;
}

/**
 * Put nails back where they started. Colours and designs are left alone.
 * A `target` of null means all five.
 */
export function restoreNails(nails: Nails, start: StartingPoints, target: NailId | null): Nails {
  if (target !== null) return updateGeometry(nails, target, start[target]);
  const next = {} as Nails;
  for (const id of NAIL_IDS) next[id] = { geometry: start[id], style: nails[id].style };
  return next;
}

/**
 * Set how big the nails are, as a share of where they started.
 *
 * Each nail keeps its own proportion to the others, so one slider makes the
 * whole hand bigger without the little finger ending up the size of the thumb.
 */
export function sizeNails(
  nails: Nails,
  start: StartingPoints,
  target: NailId | null,
  factor: number,
): Nails {
  const ids = target === null ? NAIL_IDS : [target];
  const next = { ...nails };
  for (const id of ids) {
    next[id] = {
      geometry: setSizeFactor(nails[id].geometry, start[id], factor),
      style: nails[id].style,
    };
  }
  return next;
}

/** Give the nails a named shape. Nothing moves and nothing changes size. */
export function shapeNails(nails: Nails, target: NailId | null, shape: NailShapeId): Nails {
  const ids = target === null ? NAIL_IDS : [target];
  const next = { ...nails };
  for (const id of ids) {
    next[id] = { geometry: setShape(nails[id].geometry, shape), style: nails[id].style };
  }
  return next;
}

/** Set how far the nails run past the fingertip. Nothing moves. */
export function lengthNails(nails: Nails, target: NailId | null, length: NailLengthId): Nails {
  const ids = target === null ? NAIL_IDS : [target];
  const next = { ...nails };
  for (const id of ids) {
    next[id] = { geometry: setLength(nails[id].geometry, length), style: nails[id].style };
  }
  return next;
}

/** Turn nails by a few degrees, for a hand held at an angle. */
export function turnNails(nails: Nails, target: NailId | null, degrees: number): Nails {
  const ids = target === null ? NAIL_IDS : [target];
  const next = { ...nails };
  for (const id of ids) {
    next[id] = { geometry: turnBy(nails[id].geometry, degrees), style: nails[id].style };
  }
  return next;
}

/** Replace every nail's geometry at once, for when the hand detector lands. */
export function placeAll(nails: Nails, found: Record<NailId, NailGeometry>): Nails {
  const next = {} as Nails;
  for (const id of NAIL_IDS) next[id] = { geometry: found[id], style: nails[id].style };
  return next;
}

function sameStyle(a: NailStyle, b: NailStyle): boolean {
  return (
    a.colorId === b.colorId &&
    a.finishId === b.finishId &&
    a.designId === b.designId &&
    a.decorations.length === b.decorations.length &&
    JSON.stringify(a.designParams) === JSON.stringify(b.designParams)
  );
}

/** Do all five nails match? If so the summary is one line instead of two. */
export function isUniform(nails: Nails): boolean {
  const first = nails[NAIL_IDS[0]].style;
  return NAIL_IDS.every((id) => sameStyle(nails[id].style, first));
}

/**
 * The look most nails share, and the ones that break from it.
 *
 * With no clear majority every nail counts as its own thing, which reads better
 * than pretending one of five is "the" colour.
 */
export function mainStyle(nails: Nails): { style: NailStyle; accents: NailId[] } {
  const counts = new Map<string, NailId[]>();
  for (const id of NAIL_IDS) {
    const key = JSON.stringify(nails[id].style);
    const group = counts.get(key);
    if (group) group.push(id);
    else counts.set(key, [id]);
  }

  let winner: NailId[] = [];
  for (const group of counts.values()) {
    if (group.length > winner.length) winner = group;
  }

  const accents = winner.length > 1 ? NAIL_IDS.filter((id) => !winner.includes(id)) : [];
  return { style: nails[winner[0]].style, accents };
}

/** Pull one nail out of a set, for tests and for the per-nail controls. */
export function nailAt(nails: Nails, id: NailId): Nail {
  return nails[id];
}
