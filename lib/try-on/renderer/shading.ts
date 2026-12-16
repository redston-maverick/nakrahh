/**
 * Borrowing the light off the customer's real nail.
 *
 * A flat coloured shape glued onto a photo reads instantly as a sticker. What
 * sells it is the light: the dip near the cuticle, the shine across the middle,
 * the darker edge where the nail curves away. All of that is already in the
 * photograph, so we measure it and paint the new colour through it.
 *
 * The important trick is that each nail is measured against *itself*. A nail in
 * shadow, a nail on dark skin, and a nail already wearing black polish all have
 * a narrow, dark range of brightness; stretching each nail's own range to the
 * full span is what keeps the curve visible on all of them.
 */

/** Ignore anything this far outside the mask when measuring. */
const INSIDE_ALPHA = 200;

/** Below this much variation the nail tells us nothing useful. */
const FLAT_RANGE = 12;

export interface NailLighting {
  /** How lit each pixel is, 0 darkest to 255 brightest, stretched per nail. */
  levels: Uint8Array;
  width: number;
  height: number;
  /** True when the real nail was too flat to read and we invented the light. */
  invented: boolean;
}

/** Rec. 709 luminance: how bright a colour looks, not how big its numbers are. */
function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Where the darkest and brightest fifth-of-a-percent sit, so one stray blown
 * pixel or one dark speck cannot decide the whole nail's range.
 */
function percentiles(histogram: Uint32Array, total: number): { low: number; high: number } {
  const lowTarget = total * 0.05;
  const highTarget = total * 0.95;
  let low = 0;
  let high = 255;
  let seen = 0;

  for (let value = 0; value < 256; value++) {
    seen += histogram[value];
    if (seen >= lowTarget) {
      low = value;
      break;
    }
  }

  seen = 0;
  for (let value = 0; value < 256; value++) {
    seen += histogram[value];
    if (seen >= highTarget) {
      high = value;
      break;
    }
  }

  return { low, high };
}

/** A soft dome, for when the real nail is too blurred or blown out to read. */
function inventedDome(width: number, height: number): Uint8Array {
  const levels = new Uint8Array(width * height);
  const cx = width / 2;
  const cy = height * 0.45;
  const radius = Math.max(width, height) * 0.62;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x - cx, y - cy) / radius;
      const lit = Math.max(0, 1 - distance * distance);
      levels[y * width + x] = Math.round(255 * (0.25 + 0.75 * lit));
    }
  }
  return levels;
}

/**
 * Reads the light off the photo underneath one nail.
 *
 * `photo` is the slice of the original picture behind the nail; `maskAlpha` says
 * which of those pixels are actually nail, so skin and cuticle never drag the
 * measurement around.
 */
export function readLighting(
  photo: ImageData,
  maskAlpha: Uint8ClampedArray,
): NailLighting {
  const { width, height, data } = photo;
  const count = width * height;
  const histogram = new Uint32Array(256);
  const raw = new Uint8Array(count);
  let inside = 0;

  for (let i = 0; i < count; i++) {
    const value = Math.round(luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
    raw[i] = value;
    if (maskAlpha[i * 4 + 3] >= INSIDE_ALPHA) {
      histogram[value]++;
      inside++;
    }
  }

  if (inside < 16) return { levels: inventedDome(width, height), width, height, invented: true };

  const { low, high } = percentiles(histogram, inside);
  const range = high - low;
  if (range < FLAT_RANGE) {
    return { levels: inventedDome(width, height), width, height, invented: true };
  }

  const levels = new Uint8Array(count);
  const scale = 255 / range;
  for (let i = 0; i < count; i++) {
    const stretched = (raw[i] - low) * scale;
    levels[i] = stretched < 0 ? 0 : stretched > 255 ? 255 : stretched;
  }

  return { levels, width, height, invented: false };
}

/** One sliding-window average, used twice to soften the lighting map. */
function blurLevels(
  source: Uint8Array,
  target: Uint8Array,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean,
): void {
  const window = radius * 2 + 1;
  const outer = horizontal ? height : width;
  const inner = horizontal ? width : height;
  const step = horizontal ? 1 : width;

  for (let o = 0; o < outer; o++) {
    const base = horizontal ? o * width : o;
    let sum = source[base] * (radius + 1);
    for (let i = 1; i <= radius; i++) sum += source[base + Math.min(i, inner - 1) * step];

    for (let i = 0; i < inner; i++) {
      target[base + i * step] = Math.round(sum / window);
      sum += source[base + Math.min(i + radius + 1, inner - 1) * step];
      sum -= source[base + Math.max(i - radius, 0) * step];
    }
  }
}

/** How much wider the second, broad pass is than the first. */
const BROAD_MULTIPLE = 4;

/**
 * How much of the nail's own middling detail survives into the paint.
 *
 * This is the transparency dial. At 1 the polish carries every light and dark
 * patch of the real nail and reads as a tint over it; at 0 it carries only the
 * broad curve and reads as a flat sticker. Lower it if the customer's own nail
 * still shows through; raise it if the colour looks pasted on.
 */
const DETAIL_KEEP = 0.26;

/**
 * Softens the lighting borrowed from the real nail.
 *
 * The photograph carries three quite different things: the broad curve of the
 * nail, which is what makes painted colour look real; its middling detail — the
 * white free edge, the paler moon at the cuticle, whatever polish is already on
 * it — and its grain. The last two show straight through the new colour and are
 * what make it look see-through.
 *
 * So the map is blurred twice. The narrow pass drops the grain. The broad pass
 * is blurred so hard that only the curve is left, and the difference between the
 * two — precisely the middling detail — is kept at a fraction of its strength.
 * Turning the detail down rather than the whole map down is the point: the curve
 * stays at full strength, so the polish gains coverage without going flat.
 *
 * Everything outside the nail is flattened to the nail's own average first, so
 * skin next to the edge cannot bleed a halo inwards.
 */
export function smoothLighting(
  lighting: NailLighting,
  insideAlpha: Uint8ClampedArray,
  radius: number,
): void {
  const { levels, width, height } = lighting;
  const rounded = Math.max(1, Math.round(radius));
  const count = width * height;

  let total = 0;
  let inside = 0;
  for (let i = 0; i < count; i++) {
    if (insideAlpha[i * 4 + 3] >= INSIDE_ALPHA) {
      total += levels[i];
      inside++;
    }
  }
  if (inside === 0) return;
  const mean = Math.round(total / inside);
  for (let i = 0; i < count; i++) {
    if (insideAlpha[i * 4 + 3] < INSIDE_ALPHA) levels[i] = mean;
  }

  const scratch = new Uint8Array(count);
  blurLevels(levels, scratch, width, height, rounded, true);
  blurLevels(scratch, levels, width, height, rounded, false);

  const broadRadius = Math.max(rounded * BROAD_MULTIPLE, rounded + 1);
  const broad = new Uint8Array(count);
  blurLevels(levels, scratch, width, height, broadRadius, true);
  blurLevels(scratch, broad, width, height, broadRadius, false);

  for (let i = 0; i < count; i++) {
    const value = broad[i] + DETAIL_KEEP * (levels[i] - broad[i]);
    levels[i] = value < 0 ? 0 : value > 255 ? 255 : Math.round(value);
  }
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * The layer that darkens the colour where the real nail was dark.
 *
 * `floor` is how dark the deepest shadow may get. Glossy polish has real depth,
 * so it goes low; matte polish is flatter, so it stays nearer the top.
 */
export function shadeLayer(lighting: NailLighting, floor: number): HTMLCanvasElement {
  const { levels, width, height } = lighting;
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;

  const image = context.createImageData(width, height);
  const span = 1 - floor;
  for (let i = 0; i < width * height; i++) {
    const value = Math.round(255 * (floor + span * (levels[i] / 255)));
    image.data[i * 4] = value;
    image.data[i * 4 + 1] = value;
    image.data[i * 4 + 2] = value;
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The layer that puts the shine back.
 *
 * Only the top slice of the brightness counts as a highlight; everything below
 * it is just "lit", not "shining". Multiplying alone leaves polish looking dead,
 * and this is what brings the glass back.
 */
export function highlightLayer(lighting: NailLighting, threshold = 0.78): HTMLCanvasElement {
  const { levels, width, height } = lighting;
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;

  const cut = threshold * 255;
  const span = 255 - cut;
  const image = context.createImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const above = levels[i] - cut;
    const strength = above <= 0 ? 0 : Math.min(1, above / span);
    image.data[i * 4] = 255;
    image.data[i * 4 + 1] = 255;
    image.data[i * 4 + 2] = 255;
    image.data[i * 4 + 3] = Math.round(255 * strength);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** How many slices across the nail the lighting profile is measured in. */
const PROFILE_SLICES = 48;

/**
 * Carries the nail's lighting out along an extension.
 *
 * Past the customer's own fingertip there is no nail to read light from, only
 * skin or whatever is behind the hand, and using that would print the room onto
 * the polish.
 *
 * So the real nail is measured once, across its width: how bright it is down the
 * middle, how it falls away at the edges. That single smoothed profile is then
 * drawn all the way out. Copying one row of pixels instead would streak the
 * extension with whatever noise happened to be in that row.
 */
export function carryLightingOut(
  lighting: NailLighting,
  naturalAlpha: Uint8ClampedArray,
  localOf: (x: number, y: number) => { u: number; v: number },
  edgeV: number,
): void {
  const { levels, width, height } = lighting;
  if (edgeV >= 0.999) return;

  const totals = new Float64Array(PROFILE_SLICES);
  const counts = new Uint32Array(PROFILE_SLICES);
  const slotOf = (u: number) =>
    Math.max(0, Math.min(PROFILE_SLICES - 1, Math.round(((u + 1) / 2) * (PROFILE_SLICES - 1))));

  // Measure the real nail, skipping the very cuticle and the very tip where the
  // shadow of the skin creeps in.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (naturalAlpha[index * 4 + 3] < INSIDE_ALPHA) continue;
      const { u, v } = localOf(x + 0.5, y + 0.5);
      if (v < edgeV * 0.25 || v > edgeV * 0.92) continue;
      const slot = slotOf(u);
      totals[slot] += levels[index];
      counts[slot]++;
    }
  }

  const profile = new Float64Array(PROFILE_SLICES);
  let measured = 0;
  let sum = 0;
  for (let i = 0; i < PROFILE_SLICES; i++) {
    if (counts[i] > 0) {
      profile[i] = totals[i] / counts[i];
      sum += profile[i];
      measured++;
    } else {
      profile[i] = -1;
    }
  }
  if (measured === 0) return;
  const mean = sum / measured;
  for (let i = 0; i < PROFILE_SLICES; i++) if (profile[i] < 0) profile[i] = mean;

  // Smooth it, so a speck on the real nail does not become a stripe down the
  // whole extension.
  const smooth = new Float64Array(PROFILE_SLICES);
  const reach = 4;
  for (let i = 0; i < PROFILE_SLICES; i++) {
    let total = 0;
    let n = 0;
    for (let k = -reach; k <= reach; k++) {
      const j = Math.max(0, Math.min(PROFILE_SLICES - 1, i + k));
      total += profile[j];
      n++;
    }
    smooth[i] = total / n;
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (naturalAlpha[index * 4 + 3] >= INSIDE_ALPHA) continue;
      const { u, v } = localOf(x + 0.5, y + 0.5);
      if (v <= edgeV) continue;
      // Fade a little towards the end. A long nail curves away from the light,
      // and without this the extension reads as a flat cut-out stuck on a
      // properly lit nail.
      const along = (v - edgeV) / Math.max(1 - edgeV, 1e-6);
      const level = smooth[slotOf(u)] * (1 - 0.26 * along);
      levels[index] = Math.round(Math.max(0, Math.min(255, level)));
    }
  }
}
