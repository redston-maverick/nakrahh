/**
 * Ready-made looks: a colour, a finish and a design already put together.
 *
 * This is the first thing a customer sees, because "Classic French" is a choice
 * anyone can make while "cat-eye finish over a half-moon" is not. Adding one is
 * a line here — there is no admin screen and there never needs to be.
 */

import type { DesignId, FinishId, NailStyle } from "../types.ts";

export type LookGroup = "Everyday" | "French" | "Colour" | "Sparkle" | "Art";

export interface Look {
  id: string;
  name: string;
  group: LookGroup;
  style: NailStyle;
}

function look(
  id: string,
  name: string,
  group: LookGroup,
  colorId: string,
  finishId: FinishId,
  design: DesignId = "solid",
  ink = "milk-white",
  accent = "gold",
  amount = 0.5,
): Look {
  return {
    id,
    name,
    group,
    style: {
      colorId,
      finishId,
      designId: design,
      designParams: { kind: design, inkColorId: ink, accentColorId: accent, amount },
      decorations: [],
    },
  };
}

export const LOOKS: readonly Look[] = [
  look("milky-nude", "Milky Nude", "Everyday", "milky-nude", "glossy"),
  look("bare", "Bare", "Everyday", "oat", "glossy"),
  look("soft-blush", "Soft Blush", "Everyday", "blush", "glossy"),
  look("greige", "Greige", "Everyday", "greige", "matte"),
  look("glazed-pink", "Glazed Pink", "Everyday", "glazed-pink", "shimmer"),
  look("mocha", "Mocha", "Everyday", "mocha", "glossy"),

  look("classic-french", "Classic French", "French", "glazed-pink", "glossy", "french", "milk-white", "gold", 0.28),
  look("black-french", "Black French", "French", "milky-nude", "glossy", "french", "black", "gold", 0.26),
  look("gold-french", "Gold French", "French", "blush", "glossy", "french", "gold", "milk-white", 0.24),
  look("micro-french", "Micro French", "French", "porcelain", "glossy", "french", "milk-white", "gold", 0.12),
  look("half-moon", "Half Moon", "French", "wine", "glossy", "halfmoon", "gold", "milk-white", 0.35),
  look("outlined", "Outlined", "French", "milky-nude", "glossy", "outline", "black", "gold", 0.4),

  look("cherry-red", "Cherry Red", "Colour", "cherry-red", "glossy"),
  look("classic-red", "Classic Red", "Colour", "classic-red", "glossy"),
  look("wine", "Wine", "Colour", "wine", "glossy"),
  look("espresso", "Espresso", "Colour", "espresso", "glossy"),
  look("midnight", "Midnight", "Colour", "midnight", "matte"),
  look("emerald", "Emerald", "Colour", "emerald", "glossy"),
  look("lilac", "Lilac", "Colour", "lilac", "matte"),
  look("tangerine", "Tangerine", "Colour", "tangerine", "glossy"),

  look("red-chrome", "Red Chrome", "Sparkle", "classic-red", "chrome"),
  look("pink-cat-eye", "Pink Cat-eye", "Sparkle", "rose", "cateye"),
  look("black-glitter", "Black Glitter", "Sparkle", "black", "glitter"),
  look("gold-tips", "Gold Tips", "Sparkle", "milky-nude", "shimmer", "glitterFade", "gold", "milk-white", 0.7),
  look("silver-chrome", "Silver Chrome", "Sparkle", "silver", "chrome"),
  look("pearl", "Pearl", "Sparkle", "pearl", "shimmer"),
  look("velvet-plum", "Velvet Plum", "Sparkle", "plum", "cateye", "velvet", "orchid", "milk-white", 0.5),

  look("soft-ombre", "Soft Ombre", "Art", "ballet-pink", "glossy", "ombre", "milk-white", "gold", 0.9),
  look("pink-aura", "Pink Aura", "Art", "milky-nude", "glossy", "aura", "hot-pink", "gold", 0.55),
  look("daisies", "Daisies", "Art", "sky", "glossy", "floral", "milk-white", "sunshine", 0.7),
  look("cherries", "Cherries", "Art", "milk-white", "glossy", "cherries", "cherry-red", "forest", 0.5),
  look("leopard", "Leopard", "Art", "caramel", "glossy", "leopard", "espresso", "marigold", 0.5),
  look("checker", "Checker", "Art", "milk-white", "matte", "checker", "black", "black", 0.5),
  look("marble", "Marble", "Art", "porcelain", "glossy", "marble", "slate", "gold", 0.6),
  look("hearts", "Hearts", "Art", "blush", "glossy", "hearts", "cherry-red", "milk-white", 0.5),
  look("stars", "Stars", "Art", "midnight", "glossy", "stars", "gold", "milk-white", 0.6),
  look("swirls", "Swirls", "Art", "butter", "glossy", "swirl", "milk-white", "tangerine", 0.5),
  look("zebra", "Zebra", "Art", "milk-white", "glossy", "zebra", "black", "black", 0.5),
  look("polka", "Polka", "Art", "cherry-red", "glossy", "polka", "milk-white", "gold", 0.5),
];

export const LOOK_GROUPS: readonly LookGroup[] = [
  "Everyday",
  "French",
  "Colour",
  "Sparkle",
  "Art",
];

const BY_ID = new Map(LOOKS.map((entry) => [entry.id, entry]));

export function lookById(id: string): Look | undefined {
  return BY_ID.get(id);
}

export function looksInGroup(group: LookGroup): Look[] {
  return LOOKS.filter((entry) => entry.group === group);
}
