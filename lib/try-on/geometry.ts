/**
 * Where a nail is, and what shape it is.
 *
 * Everything here is plain arithmetic on plain numbers — no canvas, no Path2D,
 * no DOM — so the maths that decides nail placement can be tested directly.
 * The renderer turns `outlineSegments` into a real path; nothing else may.
 *
 * Three spaces are in play:
 *   nail-local   u across (-1 left … 1 right), v along (0 cuticle … 1 tip)
 *   image        pixels of the working photo — where geometry is stored
 *   canvas       image pixels x a single uniform `scale`
 *
 * Storing geometry in image pixels is deliberate: one uniform scale to the
 * canvas means a rotation stays a rotation instead of turning into a shear.
 */

import type { NailGeometry, NailLengthId, NailShapeId, Point } from "./types.ts";
import { lengthById, lengthOfExtend, shapeById, shapeOf } from "./catalog/shapes.ts";

/** A nail may never be squashed smaller than this, in image pixels. */
export const MIN_EXTENT = 4;

/** The cuticle is pulled in harder than the sides: that edge shows spill most. */
export const CUTICLE_INSET_RATIO = 1.6;

/** The nail's long axis: at angle 0 it points straight up the picture. */
export function axisOf(geometry: NailGeometry): Point {
  return { x: Math.sin(geometry.angle), y: -Math.cos(geometry.angle) };
}

/** Across the nail, at a right angle to `axisOf`. */
export function perpOf(geometry: NailGeometry): Point {
  return { x: Math.cos(geometry.angle), y: Math.sin(geometry.angle) };
}

/** How far forward the painted nail reaches, extension included. */
export function reachOf(geometry: NailGeometry): number {
  return geometry.lenTip * geometry.extend;
}

/** Cuticle to the very end of the painted nail. */
export function spanOf(geometry: NailGeometry): number {
  return geometry.lenCuticle + reachOf(geometry);
}

/**
 * How far along the nail its widest point sits.
 *
 * On a natural nail that is about halfway. On a long one it sits near the
 * cuticle and everything past it tapers, which is what makes a stiletto a
 * stiletto rather than a long oval.
 */
/**
 * Where the customer's own nail ends, in nail-local terms.
 *
 * Everything past this is extension: there is no real nail under it, so the
 * renderer knows to stop reading light from the photograph there.
 */
export function naturalV(geometry: NailGeometry): number {
  const span = spanOf(geometry);
  return span === 0 ? 1 : Math.min(1, (geometry.lenCuticle + geometry.lenTip) / span);
}

export function widestV(geometry: NailGeometry): number {
  const span = spanOf(geometry);
  if (span === 0) return 0.4;
  const natural = naturalV(geometry);
  // On the customer's own nail the widest point sits a little below the middle.
  // On an extension it sits just short of the real fingertip, so the nail stays
  // full width all the way across the finger and only tapers once it is past
  // it. Narrowing earlier made a long nail look like a bottle.
  return Math.min(0.38 + (1 - natural) * 0.5, natural * 0.92);
}

/**
 * How narrow the end really is, once length is taken into account.
 *
 * A short nail cannot be filed to a point: there is no room for the sides to
 * converge. So every shape sits closer to the full width of the nail bed when
 * it is short, and reaches its true shape as it gets longer. Without this, a
 * short oval comes out as a wide blob with a nub stuck on the end.
 */
export function effectiveTipWidth(geometry: NailGeometry): number {
  const room = Math.max(0, Math.min(1, (2.6 - geometry.extend) / 2.6));
  const blunt = Math.pow(room, 0.8) * 0.72;
  return geometry.tipWidth + (1 - geometry.tipWidth) * blunt;
}


/** Nail-local (u, v) to a pixel on the photo. */
export function localToImage(geometry: NailGeometry, u: number, v: number): Point {
  const axis = axisOf(geometry);
  const perp = perpOf(geometry);
  const along = v * spanOf(geometry) - geometry.lenCuticle;
  const across = u * geometry.halfWidth;
  return {
    x: geometry.cx + across * perp.x + along * axis.x,
    y: geometry.cy + across * perp.y + along * axis.y,
  };
}

/** A pixel on the photo back to nail-local (u, v). The exact inverse. */
export function imageToLocal(geometry: NailGeometry, point: Point): { u: number; v: number } {
  const axis = axisOf(geometry);
  const perp = perpOf(geometry);
  const dx = point.x - geometry.cx;
  const dy = point.y - geometry.cy;
  const along = dx * axis.x + dy * axis.y;
  const across = dx * perp.x + dy * perp.y;
  const span = spanOf(geometry);
  return {
    u: geometry.halfWidth === 0 ? 0 : across / geometry.halfWidth,
    v: span === 0 ? 0 : (along + geometry.lenCuticle) / span,
  };
}

/** Slide the whole nail. Nothing but the centre changes. */
export function translate(geometry: NailGeometry, dx: number, dy: number): NailGeometry {
  return { ...geometry, cx: geometry.cx + dx, cy: geometry.cy + dy };
}

/** How long the customer's own nail is, ignoring any extension. */
export function lengthOf(geometry: NailGeometry): number {
  return geometry.lenCuticle + geometry.lenTip;
}

/** How wide the nail is compared with the customer's own nail length. */
export function widthRatioOf(geometry: NailGeometry): number {
  const half = lengthOf(geometry) / 2;
  return half === 0 ? 1 : geometry.halfWidth / half;
}

/** The smallest and largest a nail may be set to, as a share of its starting size. */
export const MIN_SIZE = 0.55;
export const MAX_SIZE = 1.9;

/** How big the nail is now, compared with where it started. */
export function sizeFactorOf(geometry: NailGeometry, start: NailGeometry): number {
  const from = lengthOf(start);
  return from === 0 ? 1 : lengthOf(geometry) / from;
}

/**
 * Sets the nail's size as a share of where it started, keeping its middle, its
 * direction and its shape. Going back to the same number always gives the same
 * nail, so sliding to and fro never drifts.
 */
export function setSizeFactor(
  geometry: NailGeometry,
  start: NailGeometry,
  factor: number,
): NailGeometry {
  const clamped = Math.min(MAX_SIZE, Math.max(MIN_SIZE, factor));
  const ratio = widthRatioOf(geometry);
  const half = Math.max(MIN_EXTENT, (lengthOf(start) / 2) * clamped);
  return { ...geometry, lenCuticle: half, lenTip: half, halfWidth: Math.max(MIN_EXTENT, half * ratio) };
}

/** Puts a named shape on the nail without moving it or changing its length. */
export function setShape(geometry: NailGeometry, id: NailShapeId): NailGeometry {
  const shape = shapeById(id);
  const half = lengthOf(geometry) / 2;
  return {
    ...geometry,
    tipWidth: shape.tipWidth,
    tipRound: shape.tipRound,
    cuticleCurve: shape.cuticleSquareness,
    halfWidth: Math.max(MIN_EXTENT, half * shape.widthRatio),
  };
}

/** Which named shape this nail is wearing. */
export function shapeIdOf(geometry: NailGeometry): NailShapeId {
  return shapeOf(geometry.tipWidth, geometry.tipRound);
}

/**
 * Sets how far the nail runs past the customer's own fingertip.
 *
 * Only the forward reach changes: the cuticle end stays put, because that is
 * fixed by the finger and no length of extension moves it.
 */
export function setLength(geometry: NailGeometry, id: NailLengthId): NailGeometry {
  return { ...geometry, extend: lengthById(id).extend };
}

/** Which length this nail is wearing. */
export function lengthIdOf(geometry: NailGeometry): NailLengthId {
  return lengthOfExtend(geometry.extend);
}

/** Turns the nail by a few degrees. Nothing else about it changes. */
export function turnBy(geometry: NailGeometry, degrees: number): NailGeometry {
  return { ...geometry, angle: geometry.angle + (degrees * Math.PI) / 180 };
}

/** Pull every edge inwards, the cuticle hardest. Used to keep polish off skin. */
export function insetBy(geometry: NailGeometry, inset: number): NailGeometry {
  if (inset <= 0) return geometry;
  return {
    ...geometry,
    halfWidth: Math.max(MIN_EXTENT / 2, geometry.halfWidth - inset),
    // Divided by the extension so the end pulls in by the same few real pixels
    // whatever length the nail is.
    lenTip: Math.max(MIN_EXTENT / 2, geometry.lenTip - inset / Math.max(geometry.extend, 0.01)),
    lenCuticle: Math.max(MIN_EXTENT / 2, geometry.lenCuticle - inset * CUTICLE_INSET_RATIO),
  };
}

/** How much the cuticle line smiles, in nail-local units. */
const CUTICLE_BOW = 0.05;

/** How many points each side of the outline is drawn with. */
const SIDE_STEPS = 20;

/** And how many across a rounded end, which needs to be visibly smooth. */
const CAP_STEPS = 16;

/** How many along the cuticle. */
const CUTICLE_STEPS = 8;

/** How far back from the very end the rounding of the tip begins. */
export function tipCapDepth(geometry: NailGeometry): number {
  const span = spanOf(geometry);
  return Math.min(
    0.34,
    geometry.tipRound * ((effectiveTipWidth(geometry) * geometry.halfWidth) / Math.max(span, 1)),
  );
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * How wide the nail is at a given point along it, from 0 at the cuticle to 1 at
 * the very end.
 *
 * Writing the silhouette out as one function rather than hand-placed curve
 * handles means the drawn shape, the mask and the tap target can never disagree,
 * and a shape is tuned by changing a number rather than by guessing at control
 * points.
 */
export function halfWidthAt(geometry: NailGeometry, v: number): number {
  if (v < 0 || v > 1) return 0;
  const w = widestV(geometry);
  const tip = effectiveTipWidth(geometry);
  const cuticle = 0.72 + 0.16 * geometry.cuticleCurve;

  let width: number;
  if (v <= w) {
    // From the cuticle, which is already wide, out to the widest point.
    const t = w <= 0 ? 1 : v / w;
    width = cuticle + (1 - cuticle) * Math.sin((t * Math.PI) / 2);
  } else {
    // And then the taper to the end.
    const t = (v - w) / Math.max(1 - w, 1e-6);
    width = 1 - (1 - tip) * smoothstep(t);
  }

  // Round the very end off, as a half-circle over the end's own width.
  const cap = tipCapDepth(geometry);
  if (cap > 0 && v > 1 - cap) {
    const t = (v - (1 - cap)) / cap;
    width *= Math.sqrt(Math.max(0, 1 - t * t));
  }
  return Math.max(0, width);
}

export interface Outline {
  /** The nail edge, in order, ready to be traced as a closed shape. */
  points: Point[];
}

/**
 * The nail edge: up one side, across the end, down the other, and along the
 * cuticle. Sampled from `halfWidthAt`, so the shape is exactly what that
 * function says it is.
 */
export function outlineSegments(geometry: NailGeometry): Outline {
  const points: Point[] = [];
  const cuticle = 0.72 + 0.16 * geometry.cuticleCurve;
  const cap = tipCapDepth(geometry);
  // Where the sides stop and the end begins.
  const edgeV = 1 - cap;
  const edgeWidth = halfWidthAt(geometry, edgeV);

  // Up the right side, stopping at the corner of the end.
  for (let i = 0; i <= SIDE_STEPS; i++) {
    const v = (edgeV * i) / SIDE_STEPS;
    points.push(localToImage(geometry, halfWidthAt(geometry, v), v));
  }

  // Across the end. A rounded end walks over a half-circle; a square one is a
  // straight edge, and must not be allowed to close to a point, which is what
  // put a spike on the end of every nail.
  if (cap > 1e-4) {
    for (let i = 1; i < CAP_STEPS; i++) {
      const angle = (i / CAP_STEPS) * Math.PI;
      points.push(
        localToImage(geometry, edgeWidth * Math.cos(angle), edgeV + cap * Math.sin(angle)),
      );
    }
  }

  // Back down the left side.
  for (let i = SIDE_STEPS; i >= 0; i--) {
    const v = (edgeV * i) / SIDE_STEPS;
    points.push(localToImage(geometry, -halfWidthAt(geometry, v), v));
  }

  // And home along the cuticle, which smiles a little rather than cutting
  // straight across.
  for (let i = 1; i < CUTICLE_STEPS; i++) {
    const u = -cuticle + (2 * cuticle * i) / CUTICLE_STEPS;
    const share = u / cuticle;
    points.push(localToImage(geometry, u, -CUTICLE_BOW * (1 - share * share)));
  }
  return { points };
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A box the nail certainly fits inside.
 *
 * A cubic curve never leaves the hull of its own control points, so taking the
 * extent of every anchor and control point is exact enough and cheap.
 */
export function boundingBox(geometry: NailGeometry, pad = 0): Box {
  const { points } = outlineSegments(geometry);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  return {
    x: minX - pad,
    y: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };
}

/** Is this point inside the nail? Used to work out which nail was tapped. */
export function containsPoint(geometry: NailGeometry, point: Point): boolean {
  const { u, v } = imageToLocal(geometry, point);
  if (v < -0.08 || v > 1) return false;
  // The very same silhouette the nail is drawn with, so what looks tappable is.
  // A stiletto point is a few pixels across, hence the floor: it only decides
  // which nail was meant, never what is drawn.
  return Math.abs(u) <= Math.max(halfWidthAt(geometry, Math.max(0, v)), 0.3);
}
