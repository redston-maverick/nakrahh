/** One door into the catalog, so screens never reach into its pieces. */

export { COLORS, COLOR_GROUPS, colorById, colorsInGroup, groupOfColor } from "./colors.ts";
export type { ColorGroup, NailColor } from "./colors.ts";

export { FINISHES, finishById } from "./finishes.ts";
export type { Finish } from "./finishes.ts";

export {
  DESIGNS,
  DESIGN_GROUPS,
  defaultParamsFor,
  designById,
  designsInGroup,
  groupOfDesign,
} from "./designs.ts";
export type { Design } from "./designs.ts";

export { LOOKS, LOOK_GROUPS, lookById, looksInGroup } from "./looks.ts";
export type { Look, LookGroup } from "./looks.ts";

export {
  DEFAULT_LENGTH,
  DEFAULT_SHAPE,
  LENGTHS,
  SHAPES,
  lengthById,
  lengthOfExtend,
  shapeById,
  shapeOf,
} from "./shapes.ts";
export type { NailLength, NailShape } from "./shapes.ts";
