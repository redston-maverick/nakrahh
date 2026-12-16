/**
 * The little nail pictures on the buttons.
 *
 * Drawn by the same design and finish code as the real thing, on an invented
 * nail rather than a photograph, so a swatch can never promise something the
 * nail will not do. Cat-eye really shines on the cat-eye button.
 */

import { halfWidthAt, outlineSegments } from "../geometry.ts";
import type { NailGeometry, NailStyle } from "../types.ts";
import { colorById } from "../catalog/colors.ts";
import { paintDesign } from "./designs.ts";
import { paintFinish, profileFor } from "./finishes.ts";
import { randomFor } from "./rng.ts";
import { roundnessOf, traceOutline, enterNailSpace } from "./index.ts";

/** An invented nail filling the swatch, pointing up. */
function swatchGeometry(size: number): NailGeometry {
  const inset = size * 0.1;
  const half = (size - inset * 2) / 2;
  return {
    cx: size / 2,
    cy: size / 2,
    angle: 0,
    halfWidth: half * 0.62,
    lenCuticle: half,
    lenTip: half,
    extend: 1,
    tipWidth: 0.3,
    tipRound: 1,
    cuticleCurve: 0.95,
  };
}

/**
 * A stand-in for the light off a real nail: a soft dome, so the swatch has the
 * same rounded look the finished nail will have.
 */
function shadeSwatch(context: CanvasRenderingContext2D, size: number, floor: number): void {
  const glow = context.createRadialGradient(
    size * 0.38,
    size * 0.34,
    0,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  glow.addColorStop(0, "rgba(255,255,255,0)");
  glow.addColorStop(1, `rgba(0,0,0,${(1 - floor).toFixed(2)})`);
  context.globalCompositeOperation = "multiply";
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  context.globalCompositeOperation = "source-over";
}

/** Draws one style into a small square canvas. */
export function renderSwatch(canvas: HTMLCanvasElement, style: NailStyle, size: number): void {
  const ratio = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(size * ratio);
  canvas.height = Math.round(size * ratio);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;

  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, size, size);

  const geometry = swatchGeometry(size);
  context.save();
  traceOutline(context, outlineSegments(geometry));
  context.clip();

  context.fillStyle = colorById(style.colorId).hex;
  context.fillRect(0, 0, size, size);

  const round = roundnessOf(geometry);
  const random = randomFor("swatch", style.finishId);

  context.save();
  enterNailSpace(context, geometry);
  paintDesign(
    { context, round, random, halfAt: (v) => halfWidthAt(geometry, v) },
    style.designParams,
  );
  context.restore();

  shadeSwatch(context, size, profileFor(style.finishId).shadeFloor);

  context.save();
  enterNailSpace(context, geometry);
  paintFinish({ context, round, random }, style.finishId);
  context.restore();

  context.restore();
}
