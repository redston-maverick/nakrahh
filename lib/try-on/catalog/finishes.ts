/** The six finishes, in the order they read best on the screen. */

import type { FinishId } from "../types.ts";

export interface Finish {
  id: FinishId;
  name: string;
}

export const FINISHES: readonly Finish[] = [
  { id: "glossy", name: "Glossy" },
  { id: "matte", name: "Matte" },
  { id: "shimmer", name: "Shimmer" },
  { id: "glitter", name: "Glitter" },
  { id: "chrome", name: "Chrome" },
  { id: "cateye", name: "Cat-eye" },
];

const BY_ID = new Map(FINISHES.map((finish) => [finish.id, finish]));

export function finishById(id: FinishId): Finish {
  return BY_ID.get(id) ?? FINISHES[0];
}
