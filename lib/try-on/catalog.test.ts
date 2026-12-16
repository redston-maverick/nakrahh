import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COLORS,
  COLOR_GROUPS,
  DESIGNS,
  DESIGN_GROUPS,
  FINISHES,
  LENGTHS,
  LOOKS,
  LOOK_GROUPS,
  SHAPES,
  colorById,
  colorsInGroup,
  defaultParamsFor,
  designById,
  designsInGroup,
  finishById,
  groupOfColor,
  groupOfDesign,
  looksInGroup,
} from "./catalog/index.ts";

const unique = <T>(values: readonly T[]) => new Set(values).size === values.length;

describe("colours", () => {
  it("offers a real choice", () => {
    assert.ok(COLORS.length >= 60, `only ${COLORS.length} colours`);
  });

  it("has no repeated ids or names", () => {
    assert.ok(unique(COLORS.map((c) => c.id)), "ids");
    assert.ok(unique(COLORS.map((c) => c.name)), "names");
  });

  it("is all real colour values", () => {
    for (const color of COLORS) {
      assert.match(color.hex, /^#[0-9a-f]{6}$/, `${color.name} is ${color.hex}`);
    }
  });

  it("puts every colour in a family, and leaves no family empty", () => {
    for (const color of COLORS) {
      assert.ok(COLOR_GROUPS.includes(color.group), `${color.name} is in ${color.group}`);
    }
    for (const group of COLOR_GROUPS) {
      assert.ok(colorsInGroup(group).length >= 4, `${group} has too few to be worth a tab`);
    }
  });

  it("keeps every family small enough to scan", () => {
    for (const group of COLOR_GROUPS) {
      assert.ok(colorsInGroup(group).length <= 12, `${group} is a wall of colour`);
    }
  });

  it("knows which family a colour belongs to", () => {
    assert.equal(groupOfColor("cherry-red"), "Red");
    assert.equal(groupOfColor("lilac"), "Pastel");
  });

  it("never blanks a nail over an id it does not know", () => {
    assert.ok(colorById("nonsense").hex.startsWith("#"));
  });
});

describe("designs", () => {
  it("offers a real choice", () => {
    assert.ok(DESIGNS.length >= 20, `only ${DESIGNS.length} designs`);
  });

  it("has no repeated ids or names", () => {
    assert.ok(unique(DESIGNS.map((d) => d.id)), "ids");
    assert.ok(unique(DESIGNS.map((d) => d.name)), "names");
  });

  it("puts every design in a group, and leaves no group empty", () => {
    for (const design of DESIGNS) {
      assert.ok(DESIGN_GROUPS.includes(design.group), `${design.name} is in ${design.group}`);
    }
    for (const group of DESIGN_GROUPS) {
      assert.ok(designsInGroup(group).length >= 3, `${group} has too few`);
    }
  });

  it("starts every design on colours that exist", () => {
    for (const design of DESIGNS) {
      const params = defaultParamsFor(design.id);
      assert.equal(params.kind, design.id);
      assert.equal(colorById(params.inkColorId).id, params.inkColorId, `${design.name} ink`);
      assert.equal(colorById(params.accentColorId).id, params.accentColorId, `${design.name} accent`);
      assert.ok(params.amount >= 0 && params.amount <= 1, `${design.name} amount`);
    }
  });

  it("knows which group a design belongs to", () => {
    assert.equal(groupOfDesign("french"), "Classic");
    assert.equal(groupOfDesign("leopard"), "Pattern");
  });

  it("falls back to something drawable for an unknown design", () => {
    assert.ok(designById("nonsense" as never).name.length > 0);
  });
});

describe("looks", () => {
  it("offers a real choice", () => {
    assert.ok(LOOKS.length >= 25, `only ${LOOKS.length} looks`);
  });

  it("has no repeated ids or names", () => {
    assert.ok(unique(LOOKS.map((l) => l.id)), "ids");
    assert.ok(unique(LOOKS.map((l) => l.name)), "names");
  });

  it("is built only from colours, finishes and designs that exist", () => {
    const finishes = new Set(FINISHES.map((f) => f.id));
    const designs = new Set(DESIGNS.map((d) => d.id));
    for (const look of LOOKS) {
      assert.equal(colorById(look.style.colorId).id, look.style.colorId, `${look.name} colour`);
      assert.ok(finishes.has(look.style.finishId), `${look.name} finish`);
      assert.ok(designs.has(look.style.designId), `${look.name} design`);
      assert.equal(look.style.designParams.kind, look.style.designId, `${look.name} params match`);
    }
  });

  it("leaves no group empty", () => {
    for (const group of LOOK_GROUPS) {
      assert.ok(looksInGroup(group).length >= 5, `${group} has too few`);
    }
  });
});

describe("shapes and lengths", () => {
  it("covers the shapes a salon actually offers", () => {
    const names = SHAPES.map((s) => s.name);
    for (const wanted of ["Square", "Round", "Almond", "Coffin", "Stiletto"]) {
      assert.ok(names.includes(wanted), `missing ${wanted}`);
    }
  });

  it("runs from the customer's own length upwards, never shorter", () => {
    assert.equal(LENGTHS[0].extend, 1, "the first is their own nail");
    for (let i = 1; i < LENGTHS.length; i++) {
      assert.ok(LENGTHS[i].extend > LENGTHS[i - 1].extend, `${LENGTHS[i].name} is longer`);
    }
  });

  it("keeps every shape on the same nail bed", () => {
    const widths = SHAPES.map((s) => s.widthRatio);
    assert.equal(Math.max(...widths), Math.min(...widths));
  });

  it("never blanks a nail over an id it does not know", () => {
    assert.ok(finishById("nonsense" as never).name.length > 0);
  });
});
