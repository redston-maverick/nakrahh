import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { describeAccents, describeLook, describeStyle, exportFileName } from "./summary.ts";
import { defaultNails, lengthNails, setStyle, shapeNails } from "./nail-state.ts";
import { describeShape } from "./summary.ts";
import type { NailStyle } from "./types.ts";

const style = (patch: Partial<NailStyle>): NailStyle => ({
  colorId: "cherry-red",
  finishId: "chrome",
  designId: "solid",
  designParams: { kind: "solid", inkColorId: "milk-white", accentColorId: "gold", amount: 0.5 },
  decorations: [],
  ...patch,
});

describe("describing one look", () => {
  it("names the colour and the finish", () => {
    assert.equal(describeStyle(style({})), "Cherry Red · Chrome");
  });

  it("adds the design when there is one", () => {
    const french = style({
      designId: "french",
      designParams: { kind: "french", inkColorId: "milk-white", accentColorId: "gold", amount: 0.25 },
    });
    assert.equal(describeStyle(french), "Cherry Red · Chrome · French");
  });

  it("never says 'Solid', because that is not a thing anyone says", () => {
    assert.ok(!describeStyle(style({})).includes("Solid"));
  });

  it("falls back to a real colour if the id is unknown", () => {
    assert.ok(describeStyle(style({ colorId: "nonsense" })).length > 0);
  });
});

describe("describing the odd nail out", () => {
  it("says nothing when every nail matches", () => {
    assert.equal(describeAccents([]), null);
  });

  it("names one accent finger", () => {
    assert.equal(describeAccents(["ring"]), "Accent on the ring finger");
  });

  it("calls the thumb a thumb, not a finger", () => {
    assert.equal(describeAccents(["thumb"]), "Accent on the thumb");
  });

  it("lists two accents readably", () => {
    assert.equal(describeAccents(["ring", "pinky"]), "Accents on the ring finger and little finger");
  });

  it("lists three accents readably", () => {
    assert.equal(
      describeAccents(["thumb", "ring", "pinky"]),
      "Accents on the thumb, ring finger and little finger",
    );
  });
});

describe("the whole summary", () => {
  it("gives one line when all five nails match", () => {
    const nails = setStyle(defaultNails(1000, 800), null, style({}));
    const summary = describeLook(nails);
    assert.equal(summary.headline, "Cherry Red · Chrome");
    assert.equal(summary.accent, null);
    assert.equal(summary.shape, "Oval", "their own length is just the shape");
  });

  it("gives a second line when one nail is different", () => {
    let nails = setStyle(defaultNails(1000, 800), null, style({}));
    nails = setStyle(nails, "ring", { colorId: "milk-white" });
    const summary = describeLook(nails);
    assert.equal(summary.headline, "Cherry Red · Chrome");
    assert.equal(summary.accent, "Accent on the ring finger");
  });
});

describe("the saved file", () => {
  it("is named so it can be found again", () => {
    const name = exportFileName(defaultNails(1000, 800), new Date(2026, 8, 17));
    assert.equal(name, "Nakrahh nails 2026-09-17.jpg");
  });
});

describe("describing the shape", () => {
  it("names just the shape at the customer's own length", () => {
    const nails = shapeNails(defaultNails(1000, 800), null, "almond");
    assert.equal(describeShape(nails.middle.geometry), "Almond");
  });

  it("names the length too once there is an extension", () => {
    let nails = shapeNails(defaultNails(1000, 800), null, "stiletto");
    nails = lengthNails(nails, null, "long");
    assert.equal(describeShape(nails.middle.geometry), "Long stiletto");
  });

  it("reads like something you would say out loud", () => {
    let nails = shapeNails(defaultNails(1000, 800), null, "coffin");
    nails = lengthNails(nails, null, "extra");
    assert.equal(describeShape(nails.middle.geometry), "Extra coffin");
  });
});
