/**
 * A rough guess at where the nails are. Entirely optional.
 *
 * This saves the customer some dragging and nothing more. It downloads about
 * 19 MB from a free public CDN, so it is only ever fetched on a connection that
 * can clearly afford it, it is never waited for, and if anything at all goes
 * wrong it returns nothing and the manual placement that is already on screen
 * simply stays. The hand photo is not sent anywhere: only the detector comes
 * down, and it runs here on the phone.
 *
 * It is a guess about fingers, not a measurement of nails, and it is treated
 * that way: a starting point a customer can drag.
 */

import type { NailGeometry, NailId, WorkingImage } from "./types.ts";

const VERSION = "1.0.1";
const MODULE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`;
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

/**
 * A safety net, not a deadline.
 *
 * The detector is about 10 MB over the wire, which on a phone is comfortably
 * more than ten seconds. An earlier eight-second limit meant it timed out every
 * single time and nobody ever saw it work. This only exists so a hung request
 * cannot leave the "finding your nails" line up for ever.
 */
const GIVE_UP_MS = 90_000;

/** Only the handful of things we actually call, so no package is installed. */
export interface Landmark {
  x: number;
  y: number;
}

interface HandLandmarker {
  detect(image: CanvasImageSource): {
    landmarks: Landmark[][];
    /** How sure it is, per hand. Below `MIN_CONFIDENCE` it is guessing. */
    handedness?: { score: number }[][];
  };
  close(): void;
}

interface VisionModule {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  HandLandmarker: {
    createFromOptions(
      fileset: unknown,
      options: {
        baseOptions: { modelAssetPath: string; delegate?: "GPU" | "CPU" };
        numHands: number;
        runningMode: "IMAGE";
        minHandDetectionConfidence?: number;
        minHandPresenceConfidence?: number;
      },
    ): Promise<HandLandmarker>;
  };
}

/**
 * How sure the detector has to be before we move anything.
 *
 * Asked for a hand it will find one, and at its default settings a photo with no
 * clear hand in it still comes back with twenty-one landmarks scattered over the
 * picture. Painting nails on those is where "the nails land nowhere near my
 * nails" comes from. Below this we would rather say we found nothing.
 */
const MIN_CONFIDENCE = 0.6;

/**
 * How far the five fingers may disagree about the size of the hand.
 *
 * On a real hand the last bone of each finger is a known fraction of the middle
 * finger's, so dividing each one by that fraction should give five numbers that
 * nearly match. On a bad detection they scatter. This is the cheapest way to
 * tell a hand from a set of landmarks that merely has twenty-one points in it.
 */
const MAX_FINGER_DISAGREEMENT = 2.2;

/**
 * Fetched at runtime rather than bundled.
 *
 * Routed through Function() on purpose: the build tool's "leave this import
 * alone" comment is unreliable for absolute URLs, and this is invisible to it.
 */
const importFromCdn = new Function("url", "return import(url)") as (
  url: string,
) => Promise<VisionModule>;

/** Which two joints to measure for each finger: the last knuckle, then the tip. */
const JOINTS: Record<NailId, [number, number]> = {
  thumb: [3, 4],
  index: [7, 8],
  middle: [11, 12],
  ring: [15, 16],
  pinky: [19, 20],
};

/**
 * How far short of the fingertip landmark the painted nail stops, as a share of
 * the last bone. The landmark sits on the very end of the finger; a nail stops a
 * touch before that.
 */
const TIP_INSET = 0.05;

/**
 * How much of a nail's length comes from its own finger rather than from the
 * hand as a whole.
 *
 * This is the one that decides whether a nail lands. A finger angled towards the
 * camera looks shorter in the photo, and its nail has to be drawn shorter to
 * match; taking the length from the hand's average instead drew a full-length
 * nail on a foreshortened finger, which hung off the end of it. So length is
 * mostly the finger's own, with a little of the hand's average mixed in to stop
 * one badly-placed landmark from ruining that nail.
 *
 * Width still comes from the hand as a whole. Five slightly different widths is
 * what reads as scruffy, and width barely changes with the angle of a finger.
 */
const OWN_LENGTH_SHARE = 0.75;

/**
 * How long each finger's last bone is compared with the middle finger's.
 *
 * Used to turn five separate measurements into one measurement of the hand.
 * Landmarks wobble, and sizing each nail off its own bone gave five nails of
 * five slightly different sizes — a scruffy set rather than a manicure.
 */
const BONE_RATIO: Record<NailId, number> = {
  thumb: 0.96,
  index: 0.9,
  middle: 1,
  ring: 0.94,
  pinky: 0.78,
};

/** How long each nail is, as a share of that finger's last bone. */
const NAIL_LENGTH: Record<NailId, number> = {
  thumb: 0.68,
  index: 0.62,
  middle: 0.64,
  ring: 0.62,
  pinky: 0.56,
};
const HALF_WIDTH: Record<NailId, number> = {
  thumb: 0.32,
  index: 0.26,
  middle: 0.26,
  ring: 0.26,
  pinky: 0.24,
};

interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Is this a connection we can reasonably spend about 10 MB on?
 *
 * Nobody is asked and no setting is offered, because the answer only decides
 * whether some dragging is saved. It only backs off where the download would
 * genuinely be painful: data saver on, or a properly slow connection. Safari
 * does not report this at all, and that counts as fine.
 */
export function connectionCanAfford(): boolean {
  if (typeof navigator === "undefined") return false;
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (!connection) return true;
  if (connection.saveData) return false;
  const type = connection.effectiveType;
  return type !== "slow-2g" && type !== "2g";
}

let landmarkerPromise: Promise<HandLandmarker> | null = null;

async function getLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await importFromCdn(MODULE_URL);
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      const build = (delegate: "GPU" | "CPU") =>
        vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          numHands: 1,
          runningMode: "IMAGE",
          minHandDetectionConfidence: MIN_CONFIDENCE,
          minHandPresenceConfidence: MIN_CONFIDENCE,
        });
      try {
        return await build("GPU");
      } catch {
        // Plenty of phone browsers say they have a GPU and then refuse to set it
        // up. That used to fail the whole detector, and the customer silently got
        // the untouched starting positions instead. Slower is fine; nothing waits
        // for this.
        return build("CPU");
      }
    })();
    landmarkerPromise.catch(() => {
      landmarkerPromise = null;
    });
  }
  return landmarkerPromise;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timed out")), ms)),
  ]);
}

/** Is the detector already downloaded, so a second photo is placed instantly? */
export function detectorIsReady(): boolean {
  return ready;
}

/**
 * Starts fetching the detector while the customer is still framing their shot.
 *
 * Taking a photo takes a good ten or twenty seconds, which is most of what the
 * download needs. Beginning now usually means the nails are already in place by
 * the time the photo comes back. Nothing waits on it and failure is silent.
 */
export function warmDetector(): void {
  if (!connectionCanAfford()) return;
  void getLandmarker()
    .then(() => {
      ready = true;
    })
    .catch(() => {});
}

let ready = false;

/** The two ends of a finger's last bone, in photo pixels. */
function boneOf(id: NailId, landmarks: Landmark[], image: WorkingImage) {
  const [jointIndex, tipIndex] = JOINTS[id];
  const joint = landmarks[jointIndex];
  const tip = landmarks[tipIndex];
  if (!joint || !tip) return null;

  const jx = joint.x * image.width;
  const jy = joint.y * image.height;
  const tx = tip.x * image.width;
  const ty = tip.y * image.height;
  const dx = tx - jx;
  const dy = ty - jy;
  return { tx, ty, dx, dy, length: Math.hypot(dx, dy) };
}

/**
 * One measure of the whole hand, taken from all five fingers.
 *
 * Each finger suggests a hand size by dividing its own bone by what that bone
 * should be. The middle of those five suggestions is used, so one landmark
 * landing badly moves nothing.
 */
function handMeasure(landmarks: Landmark[], image: WorkingImage): number | null {
  const guesses: number[] = [];
  for (const id of Object.keys(JOINTS) as NailId[]) {
    const bone = boneOf(id, landmarks, image);
    if (bone) guesses.push(bone.length / BONE_RATIO[id]);
  }
  if (guesses.length < 5) return null;
  guesses.sort((a, b) => a - b);

  // Five fingers that cannot agree on how big the hand is are not five fingers.
  const smallest = guesses[0];
  const largest = guesses[guesses.length - 1];
  if (smallest <= 0 || largest / smallest > MAX_FINGER_DISAGREEMENT) return null;

  return guesses[Math.floor(guesses.length / 2)];
}

/**
 * The five nails a set of landmarks implies, or nothing if they do not describe
 * a hand. Split out from the detector so it can be checked without a browser.
 */
export function nailsFromLandmarks(
  landmarks: Landmark[],
  image: WorkingImage,
): Record<NailId, NailGeometry> | null {
  if (landmarks.length < 21) return null;

  const measure = handMeasure(landmarks, image);
  if (measure === null) return null;

  const nails = {} as Record<NailId, NailGeometry>;
  for (const id of Object.keys(JOINTS) as NailId[]) {
    const geometry = toGeometry(id, landmarks, image, measure);
    if (!geometry) return null;
    nails[id] = geometry;
  }
  return nails;
}

/**
 * Turns the finger landmarks into a nail, or rejects the lot if it looks wrong.
 *
 * The nail is hung off the fingertip and grown backwards, rather than centred on
 * a point and grown both ways. If the length is a little out, the error then
 * shows up at the cuticle, under the edge of the finger, instead of leaving the
 * nail floating off the end of it — and the free edge, which is the part anyone
 * looks at, lands either way.
 *
 * Which way it points and how long it is come from that finger. How wide it is
 * comes from the hand as a whole, so the five come out as a set: thumb biggest,
 * little finger smallest, all in proportion.
 */
function toGeometry(
  id: NailId,
  landmarks: Landmark[],
  image: WorkingImage,
  measure: number,
): NailGeometry | null {
  const bone = boneOf(id, landmarks, image);
  if (!bone) return null;

  const shorter = Math.min(image.width, image.height);
  if (bone.length < shorter * 0.012 || bone.length > shorter * 0.5) return null;

  // This finger's own bone, steadied by what the rest of the hand suggests it
  // should be.
  const expected = measure * BONE_RATIO[id];
  const boneLength = bone.length * OWN_LENGTH_SHARE + expected * (1 - OWN_LENGTH_SHARE);
  const half = (boneLength * NAIL_LENGTH[id]) / 2;

  // Walk back from the fingertip: to the free edge, then to the middle.
  const ux = bone.dx / bone.length;
  const uy = bone.dy / bone.length;
  const backFromTip = bone.length * TIP_INSET + half;
  const cx = bone.tx - ux * backFromTip;
  const cy = bone.ty - uy * backFromTip;
  if (cx < 0 || cy < 0 || cx > image.width || cy > image.height) return null;

  return {
    cx,
    cy,
    angle: Math.atan2(bone.dx, -bone.dy),
    halfWidth: expected * HALF_WIDTH[id],
    lenCuticle: half,
    lenTip: half,
    extend: 1,
    tipWidth: 0.42,
    tipRound: 1,
    cuticleCurve: 0.95,
  };
}

export interface HandFound {
  nails: Record<NailId, NailGeometry>;
  /** How much of the frame the hand fills, for the "move closer" hint. */
  coverage: number;
}

/**
 * What the detector concluded.
 *
 * "No hand here" and "the detector never loaded" have to be told apart. In the
 * first case we know the photo is wrong and should say so; in the second we know
 * nothing and must not pretend otherwise. Treating them the same is how a photo
 * of a coffee cup ended up wearing five nails.
 */
export type Detection =
  | { kind: "found"; hand: HandFound }
  | { kind: "no-hand" }
  | { kind: "unavailable" };

/**
 * Has a look for a hand. Never throws, and never blocks anything.
 *
 * A hand it cannot make five sensible nails out of counts as no hand: a
 * half-placed hand would be worse than none.
 */
export async function findNails(image: WorkingImage): Promise<Detection> {
  if (!connectionCanAfford()) return { kind: "unavailable" };

  let landmarker: HandLandmarker;
  try {
    landmarker = await withTimeout(getLandmarker(), GIVE_UP_MS);
    ready = true;
  } catch {
    // Offline, blocked, too slow, unsupported: all the same as far as the
    // customer is concerned, and all mean we have learnt nothing about the photo.
    return { kind: "unavailable" };
  }

  try {
    const result = landmarker.detect(image.canvas);
    const landmarks = result.landmarks?.[0];
    if (!landmarks) return { kind: "no-hand" };

    // The detector reports how sure it is and will happily hand back a hand it
    // is barely convinced by. Those are the ones that land nowhere.
    const score = result.handedness?.[0]?.[0]?.score;
    if (typeof score === "number" && score < MIN_CONFIDENCE) return { kind: "no-hand" };

    const nails = nailsFromLandmarks(landmarks, image);
    if (!nails) return { kind: "no-hand" };

    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const point of landmarks) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }

    return {
      kind: "found",
      hand: { nails, coverage: Math.max(0, (maxX - minX) * (maxY - minY)) },
    };
  } catch {
    return { kind: "no-hand" };
  }
}

/** Lets go of the detector when the try-on is closed. */
export function releaseDetector(): void {
  const pending = landmarkerPromise;
  landmarkerPromise = null;
  ready = false;
  void pending?.then((landmarker) => landmarker.close()).catch(() => {});
}
