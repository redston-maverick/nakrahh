/**
 * Saving the finished picture to the customer's phone.
 *
 * The picture is drawn by the same renderer as the preview, at a bigger size, so
 * what gets saved is exactly what was on screen. Nothing is uploaded anywhere.
 *
 * On a phone the share sheet is used rather than a plain download: a download on
 * an iPhone quietly drops the file into Files, where nobody ever finds it again,
 * while the share sheet offers "Save Image" and puts it in the camera roll.
 */

import { downloadBlob } from "../export.ts";
import { createRenderCache, disposeRenderCache, renderScene } from "./renderer/index.ts";
import { exportFileName } from "./summary.ts";
import type { Scene } from "./types.ts";

/** Big enough to look good full screen, small enough for a phone to encode. */
const EXPORT_MAX_EDGE = 2400;

const MIME = "image/jpeg";
const QUALITY = 0.92;

export type SaveResult = "shared" | "downloaded";

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be saved."))),
      MIME,
      QUALITY,
    );
  });
}

/** Draws the whole scene at full size. Same renderer, only a different scale. */
export async function renderExport(scene: Scene): Promise<Blob> {
  const scale = EXPORT_MAX_EDGE / Math.max(scene.image.width, scene.image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(scene.image.width * scale);
  canvas.height = Math.round(scene.image.height * scale);

  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot save pictures.");

  const cache = createRenderCache();
  try {
    renderScene(context, scene, { scale, cache });
    return await toBlob(canvas);
  } finally {
    // Hand the memory straight back: a full-size canvas plus the working photo is
    // where an older iPhone starts to complain.
    disposeRenderCache(cache);
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Puts the picture somewhere the customer can find it.
 *
 * Returns how it went so the screen can say the right thing afterwards.
 * A cancelled share sheet is not a failure and is reported as such.
 */
export async function saveLook(scene: Scene): Promise<SaveResult> {
  const blob = await renderExport(scene);
  const name = exportFileName(scene.nails);
  const file = new File([blob], name, { type: MIME });

  if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    // Handed over, not awaited. Once the sheet is open the phone is in charge,
    // and some browsers never settle this promise at all — waiting on it would
    // leave the Save button spinning for ever. The slow part, drawing the
    // picture, is already done, so the button's work really is finished here.
    void navigator.share({ files: [file] }).catch(() => {});
    return "shared";
  }

  downloadBlob(name, blob);
  return "downloaded";
}
