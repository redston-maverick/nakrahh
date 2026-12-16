/**
 * Getting the customer's photo ready, without it ever leaving their phone.
 *
 * The file is read straight from the picker into a canvas here in the browser.
 * It is never uploaded, never sent to a server, and never written to a database.
 * Closing the page loses it, which is the point.
 *
 * Decoding goes through a plain image element rather than `createImageBitmap`,
 * because that newer call is only partly supported on older iPhones. An image
 * element also turns a photo the right way up on its own, using the orientation
 * the camera recorded, so there is no rotation code and no library for it.
 */

import type { WorkingImage } from "./types.ts";

/** Big enough to paint convincing nails, small enough for a phone to hold. */
export const WORKING_MAX_EDGE = 1400;

/**
 * The bigger copy kept only for saving.
 *
 * Everything on screen is measured and drawn against the working copy above,
 * which is deliberately small so dragging stays smooth. The saved picture is
 * drawn larger than that, so without this it was the working copy stretched —
 * a soft photograph with crisp nails painted on it. This is comfortably above
 * the saved size and still a fraction of what a phone camera hands over.
 */
export const DETAIL_MAX_EDGE = 2600;

/** Below this the nails are a handful of pixels and nothing will look right. */
const MIN_USABLE_EDGE = 400;

/** Below this much detail the photo is too soft to paint on believably. */
const BLUR_THRESHOLD = 55;

export type PhotoProblem = "not-an-image" | "too-small";

export class PhotoError extends Error {
  readonly problem: PhotoProblem;

  constructor(problem: PhotoProblem, message: string) {
    super(message);
    this.name = "PhotoError";
    this.problem = problem;
  }
}

export interface LoadedPhoto {
  image: WorkingImage;
  /** True when the photo looks soft. A hint on screen, never a blocker. */
  blurry: boolean;
}

function decode(file: File): Promise<{ element: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => resolve({ element, url });
    element.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new PhotoError("not-an-image", "That file isn't a photo."));
    };
    element.src = url;
  });
}

/**
 * How much fine detail the picture has.
 *
 * Neighbouring pixels in a sharp photo disagree with each other; in a blurred
 * one they all agree. Measuring that on a small copy is quick and good enough to
 * warn someone, which is all we ever do with it.
 */
function detailLevel(source: CanvasImageSource, width: number, height: number): number {
  const scale = Math.min(1, 320 / Math.max(width, height));
  const w = Math.max(8, Math.round(width * scale));
  const h = Math.max(8, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return BLUR_THRESHOLD + 1;
  context.drawImage(source, 0, 0, w, h);
  const { data } = context.getImageData(0, 0, w, h);

  const grey = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grey[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  }

  let sum = 0;
  let sumSquares = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const edge =
        4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w];
      sum += edge;
      sumSquares += edge * edge;
      count++;
    }
  }

  canvas.width = 0;
  canvas.height = 0;
  if (count === 0) return BLUR_THRESHOLD + 1;
  const mean = sum / count;
  return sumSquares / count - mean * mean;
}

/**
 * Reads a photo from the camera or the photo library and shrinks it to a size a
 * phone can redraw smoothly, keeping its shape.
 */
export async function loadPhoto(file: File): Promise<LoadedPhoto> {
  const { element, url } = await decode(file);

  try {
    // These are the already-turned-the-right-way-up dimensions.
    const sourceWidth = element.naturalWidth;
    const sourceHeight = element.naturalHeight;
    const longest = Math.max(sourceWidth, sourceHeight);

    if (longest < MIN_USABLE_EDGE) {
      throw new PhotoError("too-small", "Nails are too small to paint. Take a closer photo.");
    }

    const scale = Math.min(1, WORKING_MAX_EDGE / longest);
    const width = Math.round(sourceWidth * scale);
    const height = Math.round(sourceHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoError("not-an-image", "This browser cannot open photos.");
    context.drawImage(element, 0, 0, width, height);

    const blurry = detailLevel(canvas, width, height) < BLUR_THRESHOLD;

    return { image: { canvas, width, height, detail: detailCopy(element, longest) }, blurry };
  } finally {
    // The photo now lives in a canvas, so the file handle is no longer needed.
    URL.revokeObjectURL(url);
    element.src = "";
  }
}

/**
 * A larger copy of the photo, or nothing if there is no more detail to keep.
 *
 * Never the camera's own file: a recent phone hands over forty megapixels, and
 * holding that on a canvas is where a phone gives up. Failure here is not worth
 * losing the photo over, so it is swallowed and saving simply falls back to the
 * working copy.
 */
function detailCopy(element: HTMLImageElement, longest: number): HTMLCanvasElement | undefined {
  if (longest <= WORKING_MAX_EDGE) return undefined;
  const scale = Math.min(1, DETAIL_MAX_EDGE / longest);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(element.naturalWidth * scale);
    canvas.height = Math.round(element.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.drawImage(element, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch {
    return undefined;
  }
}

/** The sharpest copy of the photo there is, for drawing from. */
export function photoSource(image: WorkingImage): HTMLCanvasElement {
  return image.detail ?? image.canvas;
}

/** Frees a working photo. Phones are strict about how much canvas they allow. */
export function disposePhoto(image: WorkingImage): void {
  image.canvas.width = 0;
  image.canvas.height = 0;
  if (image.detail) {
    image.detail.width = 0;
    image.detail.height = 0;
  }
}
