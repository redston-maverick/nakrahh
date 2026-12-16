/**
 * The one place nails are drawn.
 *
 * The preview, the saved picture and the little swatches all come through this
 * function. Nothing else in the app draws a nail, which is why the picture you
 * save is the picture you were looking at.
 *
 * How a nail is built, in order:
 *
 *   flat colour + design + decorations      the paint, with no light on it
 *   x  the real nail's shadows              curvature
 *   +  the real nail's shine                the gloss comes back
 *   +  a trace of the real nail             ridges and grain
 *   +  the finish                           because a finish IS light
 *   trimmed to a softened nail shape
 *
 * The paint is assembled flat and lit all at once on purpose. Lighting the base
 * colour first and dropping a design on afterwards leaves the design looking
 * pasted on, because it never picks up the curve of the nail.
 *
 * Nothing is ever drawn outside a nail's own trimmed shape, so the photograph
 * itself cannot be touched. There is no "put the background back" step to get
 * wrong.
 */

import { colorById } from "../catalog/colors.ts";
import {
  axisOf,
  boundingBox,
  halfWidthAt,
  imageToLocal,
  insetBy,
  naturalV,
  outlineSegments,
  perpOf,
  spanOf,
  type Box,
  type Outline,
} from "../geometry.ts";
import { photoSource } from "../image.ts";
import { NAIL_IDS, type Nail, type NailGeometry, type NailId, type Scene } from "../types.ts";
import { blurAlpha } from "./blur.ts";
import { paintDecoration } from "./decorations.ts";
import { paintDesign } from "./designs.ts";
import { paintFinish, profileFor } from "./finishes.ts";
import { randomFor } from "./rng.ts";
import {
  carryLightingOut,
  highlightLayer,
  readLighting,
  shadeLayer,
  smoothLighting,
  type NailLighting,
} from "./shading.ts";

/** Room around the nail for the softened edge to fade into, in photo pixels. */
const PAD = 4;

/** How far the polish stops short of the real nail edge, in rendered pixels. */
const EDGE_INSET = 1.2;

/** How soft that edge is, in rendered pixels. */
const EDGE_FEATHER = 1;

export interface RenderOptions {
  /** Rendered pixels per photo pixel. The only thing that differs between the
   *  preview and the saved picture, which is what keeps them identical. */
  scale: number;
  cache?: RenderCache;
}

interface NailBuffers {
  /** Changes whenever the nail moves or the size changes, and nothing else. */
  signature: string;
  /** Which finish the light layers were built for. */
  finishKey: string;
  box: Box;
  width: number;
  height: number;
  photo: HTMLCanvasElement;
  /** The photo trimmed to the customer's own nail, for the texture pass. */
  texture: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  maskAlpha: Uint8ClampedArray;
  lighting: NailLighting;
  shade: HTMLCanvasElement;
  highlight: HTMLCanvasElement;
  paint: HTMLCanvasElement;
}

export type RenderCache = Map<NailId, NailBuffers>;

export function createRenderCache(): RenderCache {
  return new Map();
}

/** Hands every canvas back to the browser. iPhones are strict about this. */
export function disposeRenderCache(cache: RenderCache): void {
  for (const buffers of cache.values()) {
    for (const canvas of [
      buffers.photo,
      buffers.texture,
      buffers.mask,
      buffers.shade,
      buffers.highlight,
      buffers.paint,
    ]) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  cache.clear();
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser cannot draw on a canvas.");
  return context;
}

/** Puts the context into photo coordinates: draw using the photo's own pixels. */
function enterPhotoSpace(context: CanvasRenderingContext2D, box: Box, scale: number): void {
  context.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
}

/**
 * Adds nail space on top: across the nail is -1 to 1, along it is 0 at the
 * cuticle to 1 at the tip. Every design and finish draws in here.
 *
 * "The tip" is the end of the nail as painted, extension included — the same v
 * that the outline and `halfWidthAt` use. Measuring this against the customer's
 * own fingertip instead left every extension bare: a design stopped where the
 * real nail stopped and the length past it kept only the flat base colour.
 */
export function enterNailSpace(context: CanvasRenderingContext2D, geometry: NailGeometry): void {
  const axis = axisOf(geometry);
  const perp = perpOf(geometry);
  const span = spanOf(geometry);
  context.transform(
    geometry.halfWidth * perp.x,
    geometry.halfWidth * perp.y,
    span * axis.x,
    span * axis.y,
    geometry.cx - geometry.lenCuticle * axis.x,
    geometry.cy - geometry.lenCuticle * axis.y,
  );
}

/** A nail is longer than it is wide; this puts round things back to round. */
export function roundnessOf(geometry: NailGeometry): number {
  const span = spanOf(geometry);
  return span === 0 ? 1 : geometry.halfWidth / span;
}

export function traceOutline(context: CanvasRenderingContext2D, outline: Outline): void {
  const { points } = outline;
  if (points.length === 0) return;
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) context.lineTo(points[i].x, points[i].y);
  context.closePath();
}

function signatureOf(geometry: NailGeometry, scale: number): string {
  return [
    geometry.cx,
    geometry.cy,
    geometry.angle,
    geometry.halfWidth,
    geometry.lenCuticle,
    geometry.lenTip,
    geometry.extend,
    geometry.tipWidth,
    geometry.tipRound,
    geometry.cuticleCurve,
    scale,
  ]
    .map((value) => value.toFixed(3))
    .join(",");
}

/**
 * Works out the nail's shape and how it is lit.
 *
 * This is the only expensive step, and it runs when a nail is moved, never when
 * a colour is tapped. That is what makes changing colour feel instant.
 */
function buildBuffers(
  scene: Scene,
  geometry: NailGeometry,
  scale: number,
  existing: NailBuffers | undefined,
): NailBuffers {
  const box = boundingBox(geometry, PAD);
  const width = Math.max(2, Math.ceil(box.width * scale));
  const height = Math.max(2, Math.ceil(box.height * scale));

  // Reuse the canvases when the nail has only shifted a little, so dragging does
  // not hand the browser a fresh pile of memory on every frame.
  const reusable =
    existing !== undefined &&
    Math.abs(existing.width - width) <= 8 &&
    Math.abs(existing.height - height) <= 8;

  const photo = reusable ? existing.photo : makeCanvas(width, height);
  const texture = reusable ? existing.texture : makeCanvas(width, height);
  const mask = reusable ? existing.mask : makeCanvas(width, height);
  const paint = reusable ? existing.paint : makeCanvas(width, height);
  for (const canvas of [photo, texture, mask, paint]) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  const photoContext = contextOf(photo);
  photoContext.setTransform(1, 0, 0, 1, 0, 0);
  photoContext.clearRect(0, 0, width, height);
  enterPhotoSpace(photoContext, box, scale);
  photoContext.drawImage(photoSource(scene.image), 0, 0, scene.image.width, scene.image.height);

  const maskContext = contextOf(mask);
  maskContext.setTransform(1, 0, 0, 1, 0, 0);
  maskContext.clearRect(0, 0, width, height);
  enterPhotoSpace(maskContext, box, scale);
  // Stop short of the real nail edge so polish never creeps onto the skin, and
  // stop shorter still at the cuticle, where a spill is most obvious.
  traceOutline(maskContext, outlineSegments(insetBy(geometry, EDGE_INSET / scale)));
  maskContext.fillStyle = "#fff";
  maskContext.fill();

  maskContext.setTransform(1, 0, 0, 1, 0, 0);
  const maskImage = maskContext.getImageData(0, 0, width, height);
  blurAlpha(maskImage.data, width, height, Math.max(1, EDGE_FEATHER * scale));
  maskContext.putImageData(maskImage, 0, 0);

  // The customer's own nail, with no extension. Light is only ever read from in
  // here, because outside it there is no nail — only skin and background.
  const natural = { ...geometry, extend: 1 };
  const naturalContext = contextOf(texture);
  naturalContext.setTransform(1, 0, 0, 1, 0, 0);
  naturalContext.clearRect(0, 0, width, height);
  enterPhotoSpace(naturalContext, box, scale);
  traceOutline(naturalContext, outlineSegments(insetBy(natural, EDGE_INSET / scale)));
  naturalContext.fillStyle = "#fff";
  naturalContext.fill();
  naturalContext.setTransform(1, 0, 0, 1, 0, 0);
  const naturalAlpha = naturalContext.getImageData(0, 0, width, height).data;

  const photoPixels = contextOf(photo).getImageData(0, 0, width, height);
  const lighting = readLighting(photoPixels, naturalAlpha);
  // Keep the curve of the nail, lose its markings. Without this the customer's
  // own ridges and free edge read straight through the colour, and the polish
  // looks like tinted glass rather than paint.
  smoothLighting(lighting, naturalAlpha, Math.min(width, height) * 0.11);
  if (geometry.extend > 1) {
    carryLightingOut(
      lighting,
      naturalAlpha,
      (x, y) => imageToLocal(geometry, { x: x / scale + box.x, y: y / scale + box.y }),
      naturalV(geometry),
    );
  }

  // Keep the texture pass to the real nail: beyond it there is only background,
  // and rubbing that into the polish would show the room through the tip.
  naturalContext.globalCompositeOperation = "source-in";
  naturalContext.drawImage(photo, 0, 0);
  naturalContext.globalCompositeOperation = "source-over";

  return {
    signature: signatureOf(geometry, scale),
    finishKey: "",
    box,
    width,
    height,
    photo,
    texture,
    mask,
    maskAlpha: maskImage.data,
    lighting,
    shade: existing?.shade ?? makeCanvas(1, 1),
    highlight: existing?.highlight ?? makeCanvas(1, 1),
    paint,
  };
}

/** Builds the light layers for one finish. Cheap, and only on a finish change. */
function applyFinishProfile(buffers: NailBuffers, finishId: Nail["style"]["finishId"]): void {
  if (buffers.finishKey === finishId) return;
  const profile = profileFor(finishId);
  buffers.shade = shadeLayer(buffers.lighting, profile.shadeFloor);
  buffers.highlight = highlightLayer(buffers.lighting);
  buffers.finishKey = finishId;
}

function renderNail(
  target: CanvasRenderingContext2D,
  scene: Scene,
  id: NailId,
  nail: Nail,
  scale: number,
  cache: RenderCache,
): void {
  const existing = cache.get(id);
  const signature = signatureOf(nail.geometry, scale);
  const buffers =
    existing && existing.signature === signature
      ? existing
      : buildBuffers(scene, nail.geometry, scale, existing);
  cache.set(id, buffers);
  applyFinishProfile(buffers, nail.style.finishId);

  const { width, height, paint } = buffers;
  const context = contextOf(paint);
  const profile = profileFor(nail.style.finishId);

  // 1. The paint, flat and unlit. Filling the whole buffer means no corner is
  //    ever left hollow once the shape is trimmed out of it.
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.clearRect(0, 0, width, height);
  context.fillStyle = colorById(nail.style.colorId).hex;
  context.fillRect(0, 0, width, height);

  const round = roundnessOf(nail.geometry);
  const random = randomFor(id, nail.style.finishId);

  context.save();
  enterPhotoSpace(context, buffers.box, scale);
  enterNailSpace(context, nail.geometry);
  paintDesign(
    { context, round, random, halfAt: (v) => halfWidthAt(nail.geometry, v) },
    nail.style.designParams,
  );
  for (const decoration of nail.style.decorations) {
    paintDecoration({ context, round }, decoration);
  }
  context.restore();

  // 2. The real nail's light, borrowed.
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "multiply";
  context.drawImage(buffers.shade, 0, 0);

  if (profile.highlight > 0) {
    context.globalCompositeOperation = "screen";
    context.globalAlpha = profile.highlight;
    context.drawImage(buffers.highlight, 0, 0);
    context.globalAlpha = 1;
  }

  if (profile.texture > 0) {
    context.globalCompositeOperation = "overlay";
    context.globalAlpha = profile.texture;
    context.drawImage(buffers.texture, 0, 0);
    context.globalAlpha = 1;
  }

  // 3. The finish on top, because a finish is light rather than paint.
  context.save();
  enterPhotoSpace(context, buffers.box, scale);
  enterNailSpace(context, nail.geometry);
  paintFinish({ context, round, random }, nail.style.finishId);
  context.restore();

  // 4. Trim to the softened nail shape. Everything outside it disappears, so the
  //    photograph is left exactly as it was.
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(buffers.mask, 0, 0);
  context.globalCompositeOperation = "source-over";

  target.drawImage(paint, Math.round(buffers.box.x * scale), Math.round(buffers.box.y * scale));
}

/** Draws the photo with the nails painted on. */
export function renderScene(
  target: CanvasRenderingContext2D,
  scene: Scene,
  options: RenderOptions,
): void {
  const { scale } = options;
  const cache = options.cache ?? createRenderCache();

  target.setTransform(1, 0, 0, 1, 0, 0);
  target.globalCompositeOperation = "source-over";
  target.globalAlpha = 1;
  target.clearRect(0, 0, scene.image.width * scale, scene.image.height * scale);
  target.drawImage(
    photoSource(scene.image),
    0,
    0,
    scene.image.width * scale,
    scene.image.height * scale,
  );

  for (const id of NAIL_IDS) {
    renderNail(target, scene, id, scene.nails[id], scale, cache);
  }
}

/** Just the photograph, with nothing on it. */
export function renderPhoto(
  target: CanvasRenderingContext2D,
  scene: Scene,
  scale: number,
): void {
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.globalCompositeOperation = "source-over";
  target.globalAlpha = 1;
  target.clearRect(0, 0, scene.image.width * scale, scene.image.height * scale);
  target.drawImage(
    photoSource(scene.image),
    0,
    0,
    scene.image.width * scale,
    scene.image.height * scale,
  );
}

export interface OutlineOptions {
  scale: number;
  selected: NailId | null;
  /** Screen pixels per CSS pixel, so outlines stay a readable weight on a sharp
   *  phone screen instead of shrinking to hairlines. */
  pixelRatio: number;
}

/**
 * The placement view: the photo with five nail shapes drawn on it.
 *
 * No polish, no light, no measuring — just outlines, so dragging stays smooth
 * even on an old phone. The chosen nail is filled green; the rest are outlined.
 */
export function renderOutlines(
  target: CanvasRenderingContext2D,
  scene: Scene,
  options: OutlineOptions,
): void {
  const { scale, selected, pixelRatio } = options;
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.globalCompositeOperation = "source-over";
  target.globalAlpha = 1;
  target.clearRect(0, 0, scene.image.width * scale, scene.image.height * scale);
  target.drawImage(
    photoSource(scene.image),
    0,
    0,
    scene.image.width * scale,
    scene.image.height * scale,
  );

  for (const id of NAIL_IDS) {
    const geometry = scene.nails[id].geometry;
    const isSelected = id === selected;

    target.setTransform(1, 0, 0, 1, 0, 0);
    target.save();
    target.setTransform(scale, 0, 0, scale, 0, 0);
    traceOutline(target, outlineSegments(geometry));
    target.restore();

    target.fillStyle = isSelected ? "rgba(31,77,59,0.24)" : "rgba(255,255,255,0.14)";
    target.fill();
    target.lineWidth = (isSelected ? 3 : 2) * pixelRatio;
    target.strokeStyle = isSelected ? "#1f4d3b" : "rgba(255,255,255,0.92)";
    target.stroke();
  }

}
