/**
 * Softening the edge of the nail mask, by hand.
 *
 * Safari — which is every iPhone browser, including Chrome — does not support
 * canvas filters, so there is no built-in blur to lean on. Doing it ourselves is
 * not a workaround so much as an upgrade: the result is identical in every
 * browser, which is what makes the saved picture match the preview exactly.
 *
 * Two box blurs in each direction is a close enough stand-in for a real
 * gaussian, and only the transparency is touched, so no colour is ever muddied.
 */

/** One sliding-window average across each row. Edges repeat rather than fade. */
function blurRows(
  source: Uint8Array,
  target: Uint8Array,
  width: number,
  height: number,
  radius: number,
): void {
  const window = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = source[row] * (radius + 1);
    for (let x = 1; x <= radius; x++) sum += source[row + Math.min(x, width - 1)];

    for (let x = 0; x < width; x++) {
      target[row + x] = Math.round(sum / window);
      sum += source[row + Math.min(x + radius + 1, width - 1)];
      sum -= source[row + Math.max(x - radius, 0)];
    }
  }
}

/** The same sweep down each column. */
function blurColumns(
  source: Uint8Array,
  target: Uint8Array,
  width: number,
  height: number,
  radius: number,
): void {
  const window = radius * 2 + 1;
  const last = (height - 1) * width;
  for (let x = 0; x < width; x++) {
    let sum = source[x] * (radius + 1);
    for (let y = 1; y <= radius; y++) sum += source[Math.min(y, height - 1) * width + x];

    for (let y = 0; y < height; y++) {
      target[y * width + x] = Math.round(sum / window);
      sum += source[Math.min((y + radius + 1) * width, last) + x];
      sum -= source[Math.max((y - radius) * width, 0) + x];
    }
  }
}

/**
 * Feathers the transparency of an image in place. Colours are left alone.
 *
 * `radius` is in pixels of whatever canvas this is, so callers scale it with the
 * render size and a preview and an export end up equally soft.
 */
export function blurAlpha(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): void {
  const rounded = Math.round(radius);
  if (rounded < 1 || width < 1 || height < 1) return;

  const count = width * height;
  const a = new Uint8Array(count);
  const b = new Uint8Array(count);
  for (let i = 0; i < count; i++) a[i] = pixels[i * 4 + 3];

  for (let pass = 0; pass < 2; pass++) {
    blurRows(a, b, width, height, rounded);
    blurColumns(b, a, width, height, rounded);
  }

  for (let i = 0; i < count; i++) pixels[i * 4 + 3] = a[i];
}
