/**
 * Every shape the nail try-on works with.
 *
 * Two rules hold this feature together and both live here:
 *
 * 1. Geometry (where a nail is) and style (what it looks like) never share an
 *    update path. That is why changing a colour can never move a nail.
 * 2. Geometry is measured in working-image pixels, never in 0..1 fractions.
 *    A 0..1 space is not square, so rotating a nail in it would shear it.
 */

export const NAIL_IDS = ["thumb", "index", "middle", "ring", "pinky"] as const;
export type NailId = (typeof NAIL_IDS)[number];

/** What a person calls each nail, for the one line that says which is selected. */
export const NAIL_LABELS: Record<NailId, string> = {
  thumb: "Thumb",
  index: "Index",
  middle: "Middle",
  ring: "Ring",
  pinky: "Little",
};

export interface Point {
  x: number;
  y: number;
}

/**
 * Where one nail sits on the photo.
 *
 * `angle` is measured so that the nail's long axis is (sin a, -cos a): at 0 the
 * tip points straight up the picture. Lengths are split either side of the
 * centre so the cuticle and the tip move independently.
 */
export interface NailGeometry {
  cx: number;
  cy: number;
  angle: number;
  /** Half the width of the customer's own nail. */
  halfWidth: number;
  /** Centre back to the cuticle. Fixed by the finger; length never changes it. */
  lenCuticle: number;
  /** Centre forward to where the customer's own nail ends. */
  lenTip: number;
  /** 1 is their own length; above that the nail carries on past the fingertip. */
  extend: number;
  /** Half-width at the very end, as a share of `halfWidth`. Near 0 is a point. */
  tipWidth: number;
  /** 0..1 — how rounded the end edge is. 0 is cut straight across. */
  tipRound: number;
  /** 0..1 — how square the cuticle edge is. */
  cuticleCurve: number;
}

/** The shape of the end of the nail. */
export type NailShapeId =
  | "square"
  | "squoval"
  | "round"
  | "oval"
  | "almond"
  | "coffin"
  | "stiletto";

/** How far the nail goes past the customer's own fingertip. */
export type NailLengthId = "natural" | "short" | "medium" | "long" | "extra";

export type FinishId = "glossy" | "matte" | "shimmer" | "glitter" | "chrome" | "cateye";

export type DesignId =
  // plain and classic
  | "solid"
  | "french"
  | "halfmoon"
  | "tips"
  | "outline"
  // fades
  | "ombre"
  | "aura"
  | "glitterFade"
  | "velvet"
  // lines
  | "lines"
  | "diagonal"
  | "cross"
  | "chevron"
  // patterns
  | "checker"
  | "polka"
  | "marble"
  | "swirl"
  | "leopard"
  | "zebra"
  // little pictures
  | "floral"
  | "hearts"
  | "stars"
  | "bows"
  | "cherries";

/** Which drawer of the Design tab a design lives in. */
export type DesignGroup = "Classic" | "Fade" | "Lines" | "Pattern" | "Motif";

/**
 * What a design needs to draw itself.
 *
 * One shape for every design rather than a bespoke one each. A design reads the
 * colours and the single amount however it likes: for French that amount is how
 * deep the tip is, for polka how big the dots are, for marble how strong the
 * veining. It keeps twenty-odd designs from turning into twenty-odd types, and
 * it means the catalog is a list of numbers anyone can edit.
 */
export interface DesignParams {
  kind: DesignId;
  /** The design's main second colour. */
  inkColorId: string;
  /** A third colour, for designs that use one. */
  accentColorId: string;
  /** 0..1 — how much of it there is: depth, size, density or strength. */
  amount: number;
}

export type DecorationId = "star" | "heart" | "bow" | "dot" | "line" | "crescent";

/** One small drawing on a nail, placed in nail-local space (0..1 each way). */
export interface Decoration {
  id: DecorationId;
  x: number;
  y: number;
  size: number;
  rotation: number;
  colorId: string;
}

/** What one nail looks like. Plain JSON: no canvas, no bitmap, safe to store. */
export interface NailStyle {
  colorId: string;
  finishId: FinishId;
  designId: DesignId;
  designParams: DesignParams;
  decorations: Decoration[];
}

export interface Nail {
  geometry: NailGeometry;
  style: NailStyle;
}

export type Nails = Record<NailId, Nail>;

/** The photo, already turned the right way up and shrunk to a workable size. */
export interface WorkingImage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /**
   * The same photo kept at a higher resolution, purely so the saved picture has
   * real detail in it instead of a blown-up copy of the working one.
   *
   * Every measurement in the app stays in `width` x `height`, so this is only
   * ever a sharper source to draw from, never a second coordinate system.
   */
  detail?: HTMLCanvasElement;
}

export interface Scene {
  image: WorkingImage;
  nails: Nails;
}

export type Stage = "capture" | "placement" | "tryOn" | "result";
