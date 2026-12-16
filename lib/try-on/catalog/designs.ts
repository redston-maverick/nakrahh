/**
 * The designs, grouped so a customer can find one without scrolling past
 * everything else.
 *
 * Every design is drawn from its settings rather than stored as a picture, so
 * any design works with any colour and nobody has to draw a new asset. Adding
 * one means a line here and a case in the renderer.
 */

import type { DesignGroup, DesignId, DesignParams } from "../types.ts";

export interface Design {
  id: DesignId;
  name: string;
  group: DesignGroup;
  /** What the design starts as the moment it is tapped. */
  ink: string;
  accent: string;
  amount: number;
}

export const DESIGNS: readonly Design[] = [
  { id: "solid", name: "Solid", group: "Classic", ink: "milk-white", accent: "gold", amount: 0.5 },
  { id: "french", name: "French", group: "Classic", ink: "milk-white", accent: "gold", amount: 0.22 },
  { id: "halfmoon", name: "Half moon", group: "Classic", ink: "milk-white", accent: "gold", amount: 0.3 },
  { id: "tips", name: "Tips", group: "Classic", ink: "black", accent: "gold", amount: 0.3 },
  { id: "outline", name: "Outline", group: "Classic", ink: "black", accent: "gold", amount: 0.5 },

  { id: "ombre", name: "Ombre", group: "Fade", ink: "milk-white", accent: "gold", amount: 0.85 },
  { id: "aura", name: "Aura", group: "Fade", ink: "ballet-pink", accent: "gold", amount: 0.55 },
  { id: "glitterFade", name: "Glitter fade", group: "Fade", ink: "gold", accent: "milk-white", amount: 0.6 },
  { id: "velvet", name: "Velvet", group: "Fade", ink: "black", accent: "milk-white", amount: 0.5 },

  { id: "lines", name: "Lines", group: "Lines", ink: "milk-white", accent: "gold", amount: 0.5 },
  { id: "diagonal", name: "Diagonal", group: "Lines", ink: "milk-white", accent: "gold", amount: 0.5 },
  { id: "cross", name: "Cross", group: "Lines", ink: "black", accent: "gold", amount: 0.45 },
  { id: "chevron", name: "Chevron", group: "Lines", ink: "milk-white", accent: "gold", amount: 0.5 },

  { id: "checker", name: "Checker", group: "Pattern", ink: "milk-white", accent: "black", amount: 0.5 },
  { id: "polka", name: "Polka", group: "Pattern", ink: "milk-white", accent: "gold", amount: 0.5 },
  { id: "marble", name: "Marble", group: "Pattern", ink: "milk-white", accent: "gold", amount: 0.55 },
  { id: "swirl", name: "Swirl", group: "Pattern", ink: "milk-white", accent: "ballet-pink", amount: 0.5 },
  { id: "leopard", name: "Leopard", group: "Pattern", ink: "espresso", accent: "marigold", amount: 0.5 },
  { id: "zebra", name: "Zebra", group: "Pattern", ink: "black", accent: "milk-white", amount: 0.5 },

  { id: "floral", name: "Floral", group: "Motif", ink: "milk-white", accent: "butter", amount: 0.5 },
  { id: "hearts", name: "Hearts", group: "Motif", ink: "cherry-red", accent: "milk-white", amount: 0.5 },
  { id: "stars", name: "Stars", group: "Motif", ink: "gold", accent: "milk-white", amount: 0.5 },
  { id: "bows", name: "Bows", group: "Motif", ink: "rose", accent: "milk-white", amount: 0.5 },
  { id: "cherries", name: "Cherries", group: "Motif", ink: "cherry-red", accent: "forest", amount: 0.5 },
];

export const DESIGN_GROUPS: readonly DesignGroup[] = [
  "Classic",
  "Fade",
  "Lines",
  "Pattern",
  "Motif",
];

const BY_ID = new Map(DESIGNS.map((design) => [design.id, design]));

export function designById(id: DesignId): Design {
  return BY_ID.get(id) ?? DESIGNS[0];
}

export function designsInGroup(group: DesignGroup): Design[] {
  return DESIGNS.filter((design) => design.group === group);
}

/** Which drawer a design sits in, so the screen can open on the right one. */
export function groupOfDesign(id: DesignId): DesignGroup {
  return designById(id).group;
}

/** What you get the moment you tap a design, before touching any setting. */
export function defaultParamsFor(id: DesignId): DesignParams {
  const design = designById(id);
  return {
    kind: design.id,
    inkColorId: design.ink,
    accentColorId: design.accent,
    amount: design.amount,
  };
}
