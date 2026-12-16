/**
 * The polish colours.
 *
 * Everything listed is available: there is no stock and no "sorry, we're out of
 * that". Adding or removing a colour is one line. They are grouped only so the
 * screen can offer them a family at a time instead of one endless row.
 */

export type ColorGroup =
  | "Nude"
  | "Pink"
  | "Red"
  | "Berry"
  | "Brown"
  | "White"
  | "Dark"
  | "Pastel"
  | "Green"
  | "Blue"
  | "Bright"
  | "Metallic";

export interface NailColor {
  id: string;
  name: string;
  hex: string;
  group: ColorGroup;
}

export const COLORS: readonly NailColor[] = [
  { id: "milky-nude", name: "Milky Nude", hex: "#efe0d6", group: "Nude" },
  { id: "bare-beige", name: "Bare Beige", hex: "#e3c9b4", group: "Nude" },
  { id: "warm-sand", name: "Warm Sand", hex: "#d8b79b", group: "Nude" },
  { id: "greige", name: "Greige", hex: "#c9b3a4", group: "Nude" },
  { id: "caramel", name: "Caramel", hex: "#c79a6f", group: "Nude" },
  { id: "toffee", name: "Toffee", hex: "#b08865", group: "Nude" },
  { id: "oat", name: "Oat", hex: "#e6d6c3", group: "Nude" },

  { id: "glazed-pink", name: "Glazed Pink", hex: "#f3cfd5", group: "Pink" },
  { id: "ballet-pink", name: "Ballet Pink", hex: "#efb8c4", group: "Pink" },
  { id: "rose", name: "Rose", hex: "#e092a3", group: "Pink" },
  { id: "bubblegum", name: "Bubblegum", hex: "#f2a0c0", group: "Pink" },
  { id: "blush", name: "Blush", hex: "#f6dbdb", group: "Pink" },
  { id: "dusty-rose", name: "Dusty Rose", hex: "#c98b90", group: "Pink" },
  { id: "hot-pink", name: "Hot Pink", hex: "#e8437f", group: "Pink" },

  { id: "cherry-red", name: "Cherry Red", hex: "#b4121b", group: "Red" },
  { id: "classic-red", name: "Classic Red", hex: "#c8102e", group: "Red" },
  { id: "scarlet", name: "Scarlet", hex: "#d42a1f", group: "Red" },
  { id: "coral-red", name: "Coral Red", hex: "#e1523d", group: "Red" },
  { id: "brick", name: "Brick", hex: "#9c3b2e", group: "Red" },
  { id: "tomato", name: "Tomato", hex: "#e04a35", group: "Red" },

  { id: "wine", name: "Wine", hex: "#7b1e2b", group: "Berry" },
  { id: "merlot", name: "Merlot", hex: "#66222f", group: "Berry" },
  { id: "raspberry", name: "Raspberry", hex: "#b3305a", group: "Berry" },
  { id: "mulberry", name: "Mulberry", hex: "#8a3a5c", group: "Berry" },
  { id: "plum", name: "Plum", hex: "#3c2440", group: "Berry" },
  { id: "orchid", name: "Orchid", hex: "#9c5fa5", group: "Berry" },

  { id: "cinnamon", name: "Cinnamon", hex: "#9a5b3e", group: "Brown" },
  { id: "mocha", name: "Mocha", hex: "#8a6a58", group: "Brown" },
  { id: "cocoa", name: "Cocoa", hex: "#6b4436", group: "Brown" },
  { id: "chocolate", name: "Chocolate", hex: "#4a2e25", group: "Brown" },
  { id: "chestnut", name: "Chestnut", hex: "#7a4230", group: "Brown" },
  { id: "espresso", name: "Espresso", hex: "#3a2620", group: "Brown" },

  { id: "milk-white", name: "Milk White", hex: "#f7f4ef", group: "White" },
  { id: "soft-white", name: "Soft White", hex: "#ede7de", group: "White" },
  { id: "porcelain", name: "Porcelain", hex: "#f2f0ea", group: "White" },
  { id: "ivory", name: "Ivory", hex: "#f5ead6", group: "White" },

  { id: "black", name: "Black", hex: "#16131a", group: "Dark" },
  { id: "charcoal", name: "Charcoal", hex: "#33323a", group: "Dark" },
  { id: "slate", name: "Slate", hex: "#4c525c", group: "Dark" },
  { id: "navy", name: "Navy", hex: "#22304f", group: "Dark" },
  { id: "midnight", name: "Midnight", hex: "#1b2340", group: "Dark" },
  { id: "deep-green", name: "Deep Green", hex: "#1f4d3b", group: "Dark" },

  { id: "mint", name: "Mint", hex: "#cde7d8", group: "Pastel" },
  { id: "lilac", name: "Lilac", hex: "#d6ccec", group: "Pastel" },
  { id: "butter", name: "Butter", hex: "#f5e6b8", group: "Pastel" },
  { id: "sky", name: "Sky", hex: "#c9dcee", group: "Pastel" },
  { id: "peach", name: "Peach", hex: "#f6d2be", group: "Pastel" },
  { id: "lavender", name: "Lavender", hex: "#cdc2e8", group: "Pastel" },
  { id: "pistachio", name: "Pistachio", hex: "#d5e4b8", group: "Pastel" },

  { id: "sage", name: "Sage", hex: "#a3b89a", group: "Green" },
  { id: "olive", name: "Olive", hex: "#6f7544", group: "Green" },
  { id: "emerald", name: "Emerald", hex: "#1c6b4c", group: "Green" },
  { id: "forest", name: "Forest", hex: "#2c4632", group: "Green" },
  { id: "lime", name: "Lime", hex: "#9bc53d", group: "Green" },

  { id: "powder-blue", name: "Powder Blue", hex: "#a9c6de", group: "Blue" },
  { id: "cobalt", name: "Cobalt", hex: "#2455a8", group: "Blue" },
  { id: "electric-blue", name: "Electric Blue", hex: "#1b63c8", group: "Blue" },
  { id: "teal", name: "Teal", hex: "#1f6f78", group: "Blue" },
  { id: "denim", name: "Denim", hex: "#5b7aa8", group: "Blue" },

  { id: "fuchsia", name: "Fuchsia", hex: "#d4258e", group: "Bright" },
  { id: "tangerine", name: "Tangerine", hex: "#f2682a", group: "Bright" },
  { id: "marigold", name: "Marigold", hex: "#f2a81d", group: "Bright" },
  { id: "violet", name: "Violet", hex: "#6e3fb5", group: "Bright" },
  { id: "sunshine", name: "Sunshine", hex: "#f7d129", group: "Bright" },
  { id: "turquoise", name: "Turquoise", hex: "#1cb2ad", group: "Bright" },

  { id: "silver", name: "Silver", hex: "#c6c9cd", group: "Metallic" },
  { id: "gold", name: "Gold", hex: "#d4af5a", group: "Metallic" },
  { id: "rose-gold", name: "Rose Gold", hex: "#d9a08c", group: "Metallic" },
  { id: "bronze", name: "Bronze", hex: "#9c7247", group: "Metallic" },
  { id: "gunmetal", name: "Gunmetal", hex: "#5a5f66", group: "Metallic" },
  { id: "pearl", name: "Pearl", hex: "#e8e4dc", group: "Metallic" },
];

export const COLOR_GROUPS: readonly ColorGroup[] = [
  "Nude",
  "Pink",
  "Red",
  "Berry",
  "Brown",
  "White",
  "Dark",
  "Pastel",
  "Green",
  "Blue",
  "Bright",
  "Metallic",
];

const BY_ID = new Map(COLORS.map((color) => [color.id, color]));

/** Falls back to the first colour so an unknown id can never blank a nail. */
export function colorById(id: string): NailColor {
  return BY_ID.get(id) ?? COLORS[0];
}

export function colorsInGroup(group: ColorGroup): NailColor[] {
  return COLORS.filter((color) => color.group === group);
}

/** Which drawer a colour sits in, so the screen can open on the right one. */
export function groupOfColor(id: string): ColorGroup {
  return colorById(id).group;
}
