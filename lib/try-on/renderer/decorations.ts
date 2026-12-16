/**
 * Small shapes that can be dropped onto a nail.
 *
 * All drawn from curves here in the project. Nothing is traced from anyone
 * else's artwork, and there are no image files to load.
 */

import { colorById } from "../catalog/colors.ts";
import type { Decoration, DecorationId } from "../types.ts";

export interface DecorationContext {
  context: CanvasRenderingContext2D;
  /** Multiply an along-the-nail radius by this to keep round things round. */
  round: number;
}

export const DECORATION_IDS: readonly DecorationId[] = [
  "star",
  "heart",
  "bow",
  "dot",
  "line",
  "crescent",
];

export const DECORATION_NAMES: Record<DecorationId, string> = {
  star: "Star",
  heart: "Heart",
  bow: "Bow",
  dot: "Dot",
  line: "Line",
  crescent: "Crescent",
};

function star(context: CanvasRenderingContext2D, size: number): void {
  const points = 5;
  const inner = size * 0.42;
  context.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? size : inner;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
}

function heart(context: CanvasRenderingContext2D, size: number): void {
  context.beginPath();
  context.moveTo(0, size * 0.85);
  context.bezierCurveTo(-size * 1.35, size * 0.05, -size * 0.6, -size, 0, -size * 0.32);
  context.bezierCurveTo(size * 0.6, -size, size * 1.35, size * 0.05, 0, size * 0.85);
  context.closePath();
  context.fill();
}

function bow(context: CanvasRenderingContext2D, size: number): void {
  context.beginPath();
  context.moveTo(0, 0);
  context.bezierCurveTo(-size, -size * 0.85, -size * 1.1, size * 0.75, 0, 0);
  context.bezierCurveTo(size, -size * 0.85, size * 1.1, size * 0.75, 0, 0);
  context.closePath();
  context.fill();

  context.beginPath();
  context.ellipse(0, 0, size * 0.22, size * 0.28, 0, 0, Math.PI * 2);
  context.fill();
}

function crescent(context: CanvasRenderingContext2D, size: number): void {
  context.beginPath();
  context.arc(0, 0, size, 0, Math.PI * 2);
  context.arc(size * 0.42, 0, size * 0.86, 0, Math.PI * 2, true);
  context.fill("evenodd");
}

/** Draws one decoration in nail space, at the place and size it was given. */
export function paintDecoration(
  { context, round }: DecorationContext,
  decoration: Decoration,
): void {
  const { x, y, size, rotation } = decoration;
  // Nail space runs -1..1 across but 0..1 along, so a decoration placed in
  // 0..1 across has to be moved over before anything is drawn.
  const across = x * 2 - 1;

  context.save();
  context.translate(across, y);
  context.scale(1, round);
  context.rotate(rotation);
  context.fillStyle = colorById(decoration.colorId).hex;

  switch (decoration.id) {
    case "star":
      star(context, size);
      break;
    case "heart":
      heart(context, size);
      break;
    case "bow":
      bow(context, size);
      break;
    case "dot":
      context.beginPath();
      context.arc(0, 0, size * 0.6, 0, Math.PI * 2);
      context.fill();
      break;
    case "line":
      context.fillRect(-size, -size * 0.12, size * 2, size * 0.24);
      break;
    case "crescent":
      crescent(context, size);
      break;
  }
  context.restore();
}
