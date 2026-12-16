/**
 * How the polish catches the light.
 *
 * A finish is lighting, not paint, so all of this goes on after the colour and
 * the design have been lit by the real nail underneath. Every speck comes from a
 * seeded generator, so a nail sparkles identically in the preview and in the
 * saved picture, and never crawls while you look at it.
 */

import type { FinishId } from "../types.ts";
import { between, type Random } from "./rng.ts";

export interface PaintContext {
  context: CanvasRenderingContext2D;
  /** Multiply an along-the-nail radius by this to keep round things round. */
  round: number;
  random: Random;
}

/**
 * The three dials a finish turns before anything is drawn.
 *
 * `shadeFloor` is how deep the shadows go, `highlight` how much of the real
 * nail's shine is put back, and `texture` how much of the real nail's surface
 * still shows through. Matte turns the shine off entirely; chrome pushes the
 * shadows far down so the reflection has something to sit against.
 *
 * `texture` is kept very low on purpose. Polish is paint, not tinted glass: a
 * trace of the real surface keeps it from looking like a sticker, but any more
 * and the customer's own nail reads straight through the colour. It is the
 * second transparency dial, after the one in the shading.
 */
export interface FinishProfile {
  shadeFloor: number;
  highlight: number;
  texture: number;
}

const PROFILES: Record<FinishId, FinishProfile> = {
  glossy: { shadeFloor: 0.62, highlight: 0.34, texture: 0.025 },
  matte: { shadeFloor: 0.73, highlight: 0, texture: 0.02 },
  shimmer: { shadeFloor: 0.64, highlight: 0.26, texture: 0.02 },
  glitter: { shadeFloor: 0.6, highlight: 0.22, texture: 0.015 },
  chrome: { shadeFloor: 0.5, highlight: 0.45, texture: 0.01 },
  cateye: { shadeFloor: 0.56, highlight: 0.22, texture: 0.01 },
};

export function profileFor(finishId: FinishId): FinishProfile {
  return PROFILES[finishId] ?? PROFILES.glossy;
}

const OVER = 0.08;
const FULL = { x: -1 - OVER, y: -OVER, w: 2 + OVER * 2, h: 1 + OVER * 2 };

function fillAll(context: CanvasRenderingContext2D): void {
  context.fillRect(FULL.x, FULL.y, FULL.w, FULL.h);
}

/** A soft sheen up the nail, plus a bright lip along the free edge. */
function glossy({ context }: PaintContext): void {
  const sheen = context.createRadialGradient(-0.3, 0.32, 0, -0.3, 0.32, 1.1);
  sheen.addColorStop(0, "rgba(255,255,255,0.3)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0.08)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  context.globalCompositeOperation = "screen";
  context.fillStyle = sheen;
  fillAll(context);

  const lip = context.createLinearGradient(0, 0.82, 0, 1 + OVER);
  lip.addColorStop(0, "rgba(255,255,255,0)");
  lip.addColorStop(1, "rgba(255,255,255,0.22)");
  context.fillStyle = lip;
  fillAll(context);
}

/** Matte does not add light; it takes the last of the sharpness out. */
function matte(paint: PaintContext): void {
  const { context } = paint;
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "rgba(255,255,255,0.05)";
  fillAll(context);
  speckle(paint, { count: 420, min: 0.012, max: 0.022, low: 0.02, high: 0.05, tinted: false });
}

/** Fine reflective dust: many specks, each barely there. */
function shimmer(paint: PaintContext): void {
  paint.context.globalCompositeOperation = "screen";
  speckle(paint, { count: 260, min: 0.014, max: 0.03, low: 0.1, high: 0.3, tinted: false });
}

/** Bigger, brighter flecks, a few of them throwing a star. */
function glitter(paint: PaintContext): void {
  const { context, random, round } = paint;
  context.globalCompositeOperation = "screen";
  speckle(paint, { count: 90, min: 0.03, max: 0.07, low: 0.35, high: 0.9, tinted: true });

  for (let i = 0; i < 7; i++) {
    const x = between(random, -0.85, 0.85);
    const y = between(random, 0.08, 0.95);
    const size = between(random, 0.1, 0.19);
    context.fillStyle = `rgba(255,255,255,${between(random, 0.5, 0.85).toFixed(3)})`;
    context.beginPath();
    context.moveTo(x, y - size * round);
    context.lineTo(x + size * 0.17, y);
    context.lineTo(x + size, y);
    context.lineTo(x + size * 0.17, y + size * round * 0.35);
    context.lineTo(x, y + size * round);
    context.lineTo(x - size * 0.17, y + size * round * 0.35);
    context.lineTo(x - size, y);
    context.lineTo(x - size * 0.17, y);
    context.closePath();
    context.fill();
  }
}

/** A stylised curved reflection. Not a real mirror, and it does not pretend to be. */
function chrome({ context }: PaintContext): void {
  const across = context.createLinearGradient(-1, 0, 1, 0);
  across.addColorStop(0, "rgba(28,28,38,0.85)");
  across.addColorStop(0.2, "rgba(120,124,140,0.55)");
  across.addColorStop(0.38, "rgba(255,255,255,0.92)");
  across.addColorStop(0.58, "rgba(140,144,158,0.5)");
  across.addColorStop(0.82, "rgba(40,40,52,0.7)");
  across.addColorStop(1, "rgba(90,92,108,0.55)");

  context.globalCompositeOperation = "overlay";
  context.fillStyle = across;
  fillAll(context);

  const band = context.createLinearGradient(0, 0.18, 0, 0.46);
  band.addColorStop(0, "rgba(255,255,255,0)");
  band.addColorStop(0.5, "rgba(255,255,255,0.5)");
  band.addColorStop(1, "rgba(255,255,255,0)");
  context.globalCompositeOperation = "screen";
  context.fillStyle = band;
  fillAll(context);
}

/** The magnetic stripe: one bright diagonal with the polish darkening away from it. */
function cateye({ context }: PaintContext): void {
  const dark = context.createLinearGradient(-0.9, 0.08, 0.9, 0.92);
  dark.addColorStop(0, "rgba(0,0,0,0.34)");
  dark.addColorStop(0.42, "rgba(0,0,0,0)");
  dark.addColorStop(0.58, "rgba(0,0,0,0)");
  dark.addColorStop(1, "rgba(0,0,0,0.34)");
  context.globalCompositeOperation = "multiply";
  context.fillStyle = dark;
  fillAll(context);

  const glow = context.createLinearGradient(-0.9, 0.08, 0.9, 0.92);
  glow.addColorStop(0, "rgba(255,255,255,0)");
  glow.addColorStop(0.4, "rgba(255,255,255,0.1)");
  glow.addColorStop(0.5, "rgba(255,255,255,0.78)");
  glow.addColorStop(0.6, "rgba(255,255,255,0.1)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  context.globalCompositeOperation = "screen";
  context.fillStyle = glow;
  fillAll(context);
}

interface SpeckleOptions {
  count: number;
  min: number;
  max: number;
  low: number;
  high: number;
  /** Warm the specks slightly, so glitter is not a dusting of grey. */
  tinted: boolean;
}

function speckle({ context, random, round }: PaintContext, options: SpeckleOptions): void {
  for (let i = 0; i < options.count; i++) {
    const x = between(random, -1.02, 1.02);
    const y = between(random, -0.02, 1.02);
    const radius = between(random, options.min, options.max);
    const alpha = between(random, options.low, options.high).toFixed(3);
    context.fillStyle = options.tinted && random() > 0.6
      ? `rgba(255,236,206,${alpha})`
      : `rgba(255,255,255,${alpha})`;
    context.beginPath();
    context.ellipse(x, y, radius, radius * round, 0, 0, Math.PI * 2);
    context.fill();
  }
}

/** Puts the light on. The caller has already clipped this to the nail. */
export function paintFinish(paint: PaintContext, finishId: FinishId): void {
  const { context } = paint;
  context.save();
  switch (finishId) {
    case "glossy":
      glossy(paint);
      break;
    case "matte":
      matte(paint);
      break;
    case "shimmer":
      shimmer(paint);
      break;
    case "glitter":
      glitter(paint);
      break;
    case "chrome":
      chrome(paint);
      break;
    case "cateye":
      cateye(paint);
      break;
  }
  context.restore();
}
