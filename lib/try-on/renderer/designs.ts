/**
 * The patterns painted onto a nail.
 *
 * Everything is drawn from numbers rather than loaded as a picture, so any
 * design works with any colour and nothing has to be redrawn by hand. All of it
 * happens in nail space: across the nail runs -1 to 1, and along it runs 0 at
 * the cuticle to 1 at the tip. A design therefore sits in the same place on a
 * thumb and on a little finger, and on a short nail and a long one.
 *
 * Shapes are filled, not stroked. Nail space is stretched differently across
 * than along, so a stroked line would come out thicker one way than the other;
 * a filled ribbon has no such problem. `round` converts an across-the-nail size
 * into an along-the-nail one, which is how circles stay circular.
 */

import { colorById } from "../catalog/colors.ts";
import type { DesignParams } from "../types.ts";
import { between, type Random } from "./rng.ts";

export interface PaintContext {
  context: CanvasRenderingContext2D;
  /** Multiply an along-the-nail radius by this to keep round things round. */
  round: number;
  random: Random;
  /** How wide the nail is at a point along it, so a design can hug its edge. */
  halfAt: (v: number) => number;
}

const hex = (id: string) => colorById(id).hex;

/** Overshoot past the ends: the mask trims it, and gaps at the edge never show. */
const OVER = 0.12;

function fillAll(context: CanvasRenderingContext2D): void {
  context.fillRect(-1 - OVER, -OVER, 2 + OVER * 2, 1 + OVER * 2);
}

/** Two hex digits of transparency, for building gradient stops. */
function alphaHex(value: number): string {
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 255)
    .toString(16)
    .padStart(2, "0");
}

/** A circle that still looks like a circle once the nail's stretch is undone. */
function disc(
  context: CanvasRenderingContext2D,
  u: number,
  v: number,
  radius: number,
  round: number,
): void {
  context.beginPath();
  context.ellipse(u, v, radius, radius * round, 0, 0, Math.PI * 2);
  context.fill();
}

/**
 * A filled band running along a line of points, given as [u, v] pairs.
 * Used for anything wavy: marble veins, zebra stripes, swirls.
 */
function ribbon(
  context: CanvasRenderingContext2D,
  points: Array<[number, number]>,
  thickness: number,
): void {
  if (points.length < 2) return;
  context.beginPath();
  for (let i = 0; i < points.length; i++) {
    const [u, v] = points[i];
    if (i === 0) context.moveTo(u, v + thickness);
    else context.lineTo(u, v + thickness);
  }
  for (let i = points.length - 1; i >= 0; i--) {
    const [u, v] = points[i];
    context.lineTo(u, v - thickness);
  }
  context.closePath();
  context.fill();
}

// ---- classic ---------------------------------------------------------------

/** The tip, with the smile line a French manicure is named for. */
function french({ context }: PaintContext, params: DesignParams): void {
  const depth = 0.1 + params.amount * 0.35;
  const middle = 1 - depth;
  const sides = middle - depth * 0.7;
  const control = 2 * middle - sides;

  context.beginPath();
  context.moveTo(-1 - OVER, sides);
  context.quadraticCurveTo(0, control, 1 + OVER, sides);
  context.lineTo(1 + OVER, 1 + OVER);
  context.lineTo(-1 - OVER, 1 + OVER);
  context.closePath();
  context.fillStyle = hex(params.inkColorId);
  context.fill();
}

/** The same idea cut straight across instead of smiling. */
function tips({ context }: PaintContext, params: DesignParams): void {
  const depth = 0.08 + params.amount * 0.35;
  context.fillStyle = hex(params.inkColorId);
  context.fillRect(-1 - OVER, 1 - depth, 2 + OVER * 2, depth + OVER);
}

/** A crescent left bare at the cuticle, the other way round from a French. */
function halfmoon({ context }: PaintContext, params: DesignParams): void {
  // Sized in nail-local units rather than as a circle: a half moon is a wide,
  // shallow arc across the whole cuticle, not a dot in the middle of it.
  const depth = 0.16 + params.amount * 0.28;
  context.fillStyle = hex(params.inkColorId);
  context.beginPath();
  context.ellipse(0, -0.02, 1.1, depth, 0, 0, Math.PI * 2);
  context.fill();
}

/** A border following the nail's own edge. */
function outline({ context, halfAt }: PaintContext, params: DesignParams): void {
  const inset = 0.05 + params.amount * 0.07;
  context.fillStyle = hex(params.inkColorId);
  fillAll(context);

  // Punch the middle back out by drawing the same silhouette, smaller.
  context.globalCompositeOperation = "destination-out";
  context.beginPath();
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const width = Math.max(0, halfAt(v) - inset);
    const inner = inset * 0.6;
    const y = Math.min(1 - inner, Math.max(inner, v));
    if (i === 0) context.moveTo(width, y);
    else context.lineTo(width, y);
  }
  for (let i = steps; i >= 0; i--) {
    const v = i / steps;
    const width = Math.max(0, halfAt(v) - inset);
    const inner = inset * 0.6;
    const y = Math.min(1 - inner, Math.max(inner, v));
    context.lineTo(-width, y);
  }
  context.closePath();
  context.fill();
  context.globalCompositeOperation = "source-over";
}

// ---- fades -----------------------------------------------------------------

function ombre({ context }: PaintContext, params: DesignParams): void {
  const gradient = context.createLinearGradient(0, 1 + OVER, 0, -OVER);
  const color = hex(params.inkColorId);
  gradient.addColorStop(0, `${color}00`);
  gradient.addColorStop(0.45, `${color}${alphaHex(params.amount * 0.55)}`);
  gradient.addColorStop(1, `${color}${alphaHex(params.amount)}`);
  context.fillStyle = gradient;
  fillAll(context);
}

function aura({ context }: PaintContext, params: DesignParams): void {
  // Left in nail space on purpose: the glow stretches along the nail the way a
  // real aura manicure does, rather than sitting on it as a flat circle.
  const centre = 0.46;
  const radius = Math.max(0.2, params.amount);
  const gradient = context.createRadialGradient(0, centre, 0, 0, centre, radius);
  const color = hex(params.inkColorId);
  gradient.addColorStop(0, `${color}ff`);
  gradient.addColorStop(0.55, `${color}${alphaHex(0.5)}`);
  gradient.addColorStop(1, `${color}00`);
  context.fillStyle = gradient;
  fillAll(context);
}

/** Sparkle gathered at the tip and thinning out towards the cuticle. */
function glitterFade(paint: PaintContext, params: DesignParams): void {
  const { context, random, round } = paint;
  const color = hex(params.inkColorId);
  const gradient = context.createLinearGradient(0, 1 + OVER, 0, 0.1);
  gradient.addColorStop(0, `${color}${alphaHex(0.55 * params.amount)}`);
  gradient.addColorStop(1, `${color}00`);
  context.fillStyle = gradient;
  fillAll(context);

  const count = Math.round(70 + params.amount * 90);
  for (let i = 0; i < count; i++) {
    // Squared keeps them crowding the tip rather than spreading evenly.
    const v = 1 - Math.pow(random(), 2) * 0.9;
    const u = between(random, -1.02, 1.02);
    context.fillStyle = random() > 0.45 ? color : hex(params.accentColorId);
    context.globalAlpha = between(random, 0.4, 0.95);
    disc(context, u, v, between(random, 0.03, 0.075), round);
  }
  context.globalAlpha = 1;
}

/** A soft, brushed band, the way velvet catches the light. */
function velvet({ context }: PaintContext, params: DesignParams): void {
  const color = hex(params.inkColorId);
  const gradient = context.createLinearGradient(-1, 0, 1, 1);
  gradient.addColorStop(0, `${color}00`);
  gradient.addColorStop(0.42, `${color}${alphaHex(0.55 * params.amount)}`);
  gradient.addColorStop(0.5, `${color}${alphaHex(0.75 * params.amount)}`);
  gradient.addColorStop(0.58, `${color}${alphaHex(0.55 * params.amount)}`);
  gradient.addColorStop(1, `${color}00`);
  context.fillStyle = gradient;
  fillAll(context);
}

// ---- lines -----------------------------------------------------------------

function lines({ context }: PaintContext, params: DesignParams): void {
  const thickness = 0.02 + params.amount * 0.03;
  context.fillStyle = hex(params.inkColorId);
  for (const v of [0.58, 0.72, 0.86]) {
    context.fillRect(-1 - OVER, v, 2 + OVER * 2, thickness);
  }
}

function diagonal({ context }: PaintContext, params: DesignParams): void {
  const thickness = 0.1 + params.amount * 0.18;
  context.fillStyle = hex(params.inkColorId);
  context.beginPath();
  context.moveTo(-1 - OVER, 1 + OVER);
  context.lineTo(1 + OVER, 0.25);
  context.lineTo(1 + OVER, 0.25 + thickness);
  context.lineTo(-1 - OVER, 1 + OVER + thickness);
  context.closePath();
  context.fill();
}

function cross({ context }: PaintContext, params: DesignParams): void {
  const thickness = 0.02 + params.amount * 0.03;
  context.fillStyle = hex(params.inkColorId);
  for (const sign of [1, -1]) {
    context.save();
    context.translate(0, 0.55);
    context.beginPath();
    context.moveTo(-1.2 * sign, -0.42 - thickness);
    context.lineTo(1.2 * sign, 0.42 - thickness);
    context.lineTo(1.2 * sign, 0.42 + thickness);
    context.lineTo(-1.2 * sign, -0.42 + thickness);
    context.closePath();
    context.fill();
    context.restore();
  }
}

function chevron({ context }: PaintContext, params: DesignParams): void {
  const thickness = 0.03 + params.amount * 0.04;
  context.fillStyle = hex(params.inkColorId);
  for (const base of [0.5, 0.72]) {
    ribbon(
      context,
      [
        [-1.15, base + 0.2],
        [0, base],
        [1.15, base + 0.2],
      ],
      thickness,
    );
  }
}

// ---- patterns --------------------------------------------------------------

function checker({ context }: PaintContext, params: DesignParams): void {
  const cells = Math.round(3 + (1 - params.amount) * 3);
  const w = (2 + OVER * 2) / cells;
  const h = (1 + OVER * 2) / cells;
  context.fillStyle = hex(params.inkColorId);
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      if ((row + col) % 2 === 0) continue;
      context.fillRect(-1 - OVER + col * w, -OVER + row * h, w, h);
    }
  }
}

function polka({ context, random, round }: PaintContext, params: DesignParams): void {
  const radius = 0.13 + params.amount * 0.12;
  context.fillStyle = hex(params.inkColorId);
  for (let i = 0; i < 9; i++) {
    disc(context, between(random, -0.85, 0.85), between(random, 0.08, 0.94), radius, round);
  }
}

/** Veins wandering down the nail, the way stone is marked. */
function marble({ context, random }: PaintContext, params: DesignParams): void {
  const veins = 3;
  for (let i = 0; i < veins; i++) {
    const points: Array<[number, number]> = [];
    let u = between(random, -0.9, 0.9);
    for (let step = 0; step <= 8; step++) {
      points.push([u, (step / 8) * 1.1 - 0.05]);
      u += between(random, -0.35, 0.35);
    }
    context.fillStyle = i === 0 ? hex(params.accentColorId) : hex(params.inkColorId);
    context.globalAlpha = between(random, 0.6, 0.95) * (0.5 + params.amount * 0.5);
    ribbon(context, points, 0.022 + random() * 0.03);
  }
  context.globalAlpha = 1;
}

function swirl({ context, random }: PaintContext, params: DesignParams): void {
  const thickness = 0.04 + params.amount * 0.05;
  for (let i = 0; i < 2; i++) {
    const points: Array<[number, number]> = [];
    const flip = i === 0 ? 1 : -1;
    for (let step = 0; step <= 16; step++) {
      const t = step / 16;
      points.push([flip * Math.sin(t * Math.PI * 1.6) * 0.72, t * 1.05 - 0.02]);
    }
    context.fillStyle = i === 0 ? hex(params.inkColorId) : hex(params.accentColorId);
    ribbon(context, points, thickness);
    void random;
  }
}

function leopard({ context, random, round }: PaintContext, params: DesignParams): void {
  const spots = Math.round(4 + params.amount * 4);
  for (let i = 0; i < spots; i++) {
    const u = between(random, -0.85, 0.85);
    const v = between(random, 0.08, 0.95);
    const radius = between(random, 0.22, 0.36);
    // A soft middle with a broken ring around it, which is what reads as leopard.
    context.fillStyle = hex(params.accentColorId);
    context.globalAlpha = 0.8;
    disc(context, u, v, radius * 0.62, round);
    context.globalAlpha = 1;
    context.fillStyle = hex(params.inkColorId);
    const arcs = 3;
    for (let a = 0; a < arcs; a++) {
      const angle = between(random, 0, Math.PI * 2);
      disc(
        context,
        u + Math.cos(angle) * radius,
        v + Math.sin(angle) * radius * round,
        radius * 0.34,
        round,
      );
    }
  }
}

function zebra({ context, random }: PaintContext, params: DesignParams): void {
  const stripes = Math.round(4 + params.amount * 3);
  context.fillStyle = hex(params.inkColorId);
  for (let i = 0; i < stripes; i++) {
    const base = (i / stripes) * 1.1 - 0.05;
    const lean = between(random, -0.3, 0.3);
    ribbon(
      context,
      [
        [-1.2, base],
        [-0.3, base + lean * 0.4],
        [0.4, base + lean],
        [1.2, base + lean * 1.4],
      ],
      between(random, 0.025, 0.055),
    );
  }
}

// ---- little pictures -------------------------------------------------------

export interface FlowerOptions {
  u: number;
  v: number;
  radius: number;
  petals: number;
  petalColorId: string;
  centerColorId: string;
  rotation: number;
}

/** One small flower, built from curves. */
export function flower({ context, round }: PaintContext, options: FlowerOptions): void {
  const { u, v, radius, petals, rotation } = options;
  context.save();
  context.translate(u, v);
  // Draw in a square space, so petals are petals rather than stretched ovals.
  context.scale(1, round);

  context.fillStyle = hex(options.petalColorId);
  for (let i = 0; i < petals; i++) {
    const angle = rotation + (i * Math.PI * 2) / petals;
    const spread = radius * 0.62;
    context.beginPath();
    context.moveTo(0, 0);
    context.quadraticCurveTo(
      Math.cos(angle - 0.85) * spread,
      Math.sin(angle - 0.85) * spread,
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
    );
    context.quadraticCurveTo(
      Math.cos(angle + 0.85) * spread,
      Math.sin(angle + 0.85) * spread,
      0,
      0,
    );
    context.closePath();
    context.fill();
  }

  context.fillStyle = hex(options.centerColorId);
  context.beginPath();
  context.arc(0, 0, radius * 0.26, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

/** Somewhere sensible to put a motif, three of them, never overlapping much. */
const MOTIF_SPOTS: Array<[number, number, number]> = [
  [-0.3, 0.68, 0.55],
  [0.36, 0.42, 0.44],
  [-0.15, 0.2, 0.36],
];

function motifs(
  paint: PaintContext,
  params: DesignParams,
  draw: (u: number, v: number, size: number, index: number) => void,
): void {
  const count = Math.max(1, Math.round(1 + params.amount * 2));
  for (let i = 0; i < count; i++) {
    const [u, v, size] = MOTIF_SPOTS[i % MOTIF_SPOTS.length];
    draw(u, v, size, i);
  }
}

function floral(paint: PaintContext, params: DesignParams): void {
  motifs(paint, params, (u, v, size) => {
    flower(paint, {
      u,
      v,
      radius: size,
      petals: 5,
      petalColorId: params.inkColorId,
      centerColorId: params.accentColorId,
      rotation: between(paint.random, 0, Math.PI),
    });
  });
}

function hearts(paint: PaintContext, params: DesignParams): void {
  const { context, round } = paint;
  motifs(paint, params, (u, v, size, index) => {
    context.save();
    context.translate(u, v);
    context.scale(1, round);
    context.rotate(between(paint.random, -0.4, 0.4));
    context.fillStyle = index === 1 ? hex(params.accentColorId) : hex(params.inkColorId);
    const r = size * 0.8;
    context.beginPath();
    context.moveTo(0, r * 0.85);
    context.bezierCurveTo(-r * 1.35, r * 0.05, -r * 0.6, -r, 0, -r * 0.32);
    context.bezierCurveTo(r * 0.6, -r, r * 1.35, r * 0.05, 0, r * 0.85);
    context.closePath();
    context.fill();
    context.restore();
  });
}

function stars(paint: PaintContext, params: DesignParams): void {
  const { context, round } = paint;
  motifs(paint, params, (u, v, size, index) => {
    context.save();
    context.translate(u, v);
    context.scale(1, round);
    context.rotate(between(paint.random, 0, Math.PI));
    context.fillStyle = index === 1 ? hex(params.accentColorId) : hex(params.inkColorId);
    const points = 5;
    const outer = size * 0.85;
    const inner = outer * 0.42;
    context.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.restore();
  });
}

function bows(paint: PaintContext, params: DesignParams): void {
  const { context, round } = paint;
  motifs(paint, params, (u, v, size) => {
    context.save();
    context.translate(u, v);
    context.scale(1, round);
    context.fillStyle = hex(params.inkColorId);
    const r = size * 0.9;
    context.beginPath();
    context.moveTo(0, 0);
    context.bezierCurveTo(-r, -r * 0.85, -r * 1.1, r * 0.75, 0, 0);
    context.bezierCurveTo(r, -r * 0.85, r * 1.1, r * 0.75, 0, 0);
    context.closePath();
    context.fill();
    context.fillStyle = hex(params.accentColorId);
    context.beginPath();
    context.ellipse(0, 0, r * 0.22, r * 0.28, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  });
}

function cherries(paint: PaintContext, params: DesignParams): void {
  const { context, round } = paint;
  motifs(paint, params, (u, v, size) => {
    const r = size * 0.42;
    // two stems meeting above the fruit
    context.fillStyle = hex(params.accentColorId);
    ribbon(
      context,
      [
        [u - r, v - r * round * 0.4],
        [u - r * 0.3, v - r * round * 2.2],
        [u + r * 0.2, v - r * round * 2.8],
      ],
      r * 0.09,
    );
    ribbon(
      context,
      [
        [u + r, v - r * round * 0.1],
        [u + r * 0.6, v - r * round * 2],
        [u + r * 0.2, v - r * round * 2.8],
      ],
      r * 0.09,
    );
    context.fillStyle = hex(params.inkColorId);
    disc(context, u - r, v, r, round);
    disc(context, u + r, v + r * round * 0.3, r, round);
  });
}

/** Paints one design over the flat base colour. Solid needs nothing at all. */
export function paintDesign(paint: PaintContext, params: DesignParams): void {
  const { context } = paint;
  context.save();
  switch (params.kind) {
    case "solid":
      break;
    case "french":
      french(paint, params);
      break;
    case "tips":
      tips(paint, params);
      break;
    case "halfmoon":
      halfmoon(paint, params);
      break;
    case "outline":
      outline(paint, params);
      break;
    case "ombre":
      ombre(paint, params);
      break;
    case "aura":
      aura(paint, params);
      break;
    case "glitterFade":
      glitterFade(paint, params);
      break;
    case "velvet":
      velvet(paint, params);
      break;
    case "lines":
      lines(paint, params);
      break;
    case "diagonal":
      diagonal(paint, params);
      break;
    case "cross":
      cross(paint, params);
      break;
    case "chevron":
      chevron(paint, params);
      break;
    case "checker":
      checker(paint, params);
      break;
    case "polka":
      polka(paint, params);
      break;
    case "marble":
      marble(paint, params);
      break;
    case "swirl":
      swirl(paint, params);
      break;
    case "leopard":
      leopard(paint, params);
      break;
    case "zebra":
      zebra(paint, params);
      break;
    case "floral":
      floral(paint, params);
      break;
    case "hearts":
      hearts(paint, params);
      break;
    case "stars":
      stars(paint, params);
      break;
    case "bows":
      bows(paint, params);
      break;
    case "cherries":
      cherries(paint, params);
      break;
  }
  context.restore();
}
