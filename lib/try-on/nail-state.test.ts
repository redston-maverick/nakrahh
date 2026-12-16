import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyToAll,
  defaultGeometryFor,
  defaultNails,
  defaultStartingPoints,
  defaultStyle,
  isUniform,
  mainStyle,
  placeAll,
  restoreNails,
  setStyle,
  lengthNails,
  shapeNails,
  sizeNails,
  turnNails,
  updateGeometry,
} from "./nail-state.ts";
import { lengthIdOf, reachOf, shapeIdOf, sizeFactorOf } from "./geometry.ts";
import { NAIL_IDS, type NailGeometry, type NailId, type Nails } from "./types.ts";

const start = defaultStartingPoints(1200, 900);

const W = 1200;
const H = 900;
const fresh = () => defaultNails(W, H);

const others = (id: NailId) => NAIL_IDS.filter((other) => other !== id);

describe("defaults", () => {
  it("gives all five nails a place on the photo", () => {
    const nails = fresh();
    for (const id of NAIL_IDS) {
      const { cx, cy, halfWidth, lenTip, lenCuticle } = nails[id].geometry;
      assert.ok(cx > 0 && cx < W, `${id} sits inside the width`);
      assert.ok(cy > 0 && cy < H, `${id} sits inside the height`);
      assert.ok(halfWidth > 0 && lenTip > 0 && lenCuticle > 0, `${id} has a real size`);
    }
  });

  it("makes the thumb the biggest and the little finger the smallest", () => {
    const nails = fresh();
    const widths = NAIL_IDS.map((id) => nails[id].geometry.halfWidth);
    assert.equal(Math.max(...widths), nails.thumb.geometry.halfWidth);
    assert.equal(Math.min(...widths), nails.pinky.geometry.halfWidth);
  });

  it("lays the fingers out left to right", () => {
    const nails = fresh();
    const xs = NAIL_IDS.map((id) => nails[id].geometry.cx);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1], "each nail is right of the last");
  });

  it("scales with the photo instead of assuming a size", () => {
    const small = defaultGeometryFor("middle", 600, 450);
    const large = defaultGeometryFor("middle", 1200, 900);
    assert.equal(large.halfWidth, small.halfWidth * 2);
    assert.equal(large.cx, small.cx * 2);
  });

  it("starts every nail on the same bare look", () => {
    assert.equal(isUniform(fresh()), true);
  });
});

describe("one nail at a time", () => {
  it("moves only the nail asked for, and leaves the rest the very same objects", () => {
    const nails = fresh();
    const moved: NailGeometry = { ...nails.ring.geometry, cx: 999 };
    const next = updateGeometry(nails, "ring", moved);

    assert.equal(next.ring.geometry.cx, 999);
    for (const id of others("ring")) {
      assert.equal(next[id], nails[id], `${id} must be untouched`);
    }
  });

  it("keeps a nail's look when it is moved", () => {
    const nails = setStyle(fresh(), null, { colorId: "cherry-red" });
    const next = updateGeometry(nails, "index", { ...nails.index.geometry, cx: 10 });
    assert.equal(next.index.style.colorId, "cherry-red");
  });

  it("keeps a nail's place when its look changes", () => {
    const nails = fresh();
    const before = nails.middle.geometry;
    const next = setStyle(nails, "middle", { colorId: "cherry-red", finishId: "chrome" });
    assert.equal(next.middle.geometry, before, "the very same geometry object comes back");
  });

  it("paints one nail without touching the other four", () => {
    const nails = fresh();
    const next = setStyle(nails, "ring", { colorId: "cherry-red" });
    assert.equal(next.ring.style.colorId, "cherry-red");
    for (const id of others("ring")) {
      assert.equal(next[id], nails[id], `${id} must be untouched`);
      assert.equal(next[id].style.colorId, "milky-nude");
    }
    assert.equal(isUniform(next), false);
  });
});

describe("apply to all", () => {
  it("paints every nail when no single nail is picked", () => {
    const next = setStyle(fresh(), null, { colorId: "cherry-red" });
    for (const id of NAIL_IDS) assert.equal(next[id].style.colorId, "cherry-red");
    assert.equal(isUniform(next), true);
  });

  it("never moves a nail while painting all five", () => {
    const nails = fresh();
    const next = setStyle(nails, null, { finishId: "matte" });
    for (const id of NAIL_IDS) {
      assert.equal(next[id].geometry, nails[id].geometry, `${id} stays put`);
    }
  });

  it("spreads one nail's look to the rest", () => {
    const nails = setStyle(fresh(), "ring", { colorId: "cherry-red", finishId: "chrome" });
    const next = applyToAll(nails, "ring");
    for (const id of NAIL_IDS) {
      assert.equal(next[id].style.colorId, "cherry-red");
      assert.equal(next[id].style.finishId, "chrome");
      assert.equal(next[id].geometry, nails[id].geometry, `${id} stays put`);
    }
    assert.equal(isUniform(next), true);
  });
});

describe("reset", () => {
  const scrambled = (): Nails => {
    let nails = fresh();
    for (const id of NAIL_IDS) {
      nails = updateGeometry(nails, id, { ...nails[id].geometry, cx: 5, cy: 5, angle: 2, halfWidth: 99 });
    }
    return setStyle(nails, null, { colorId: "cherry-red", finishId: "glitter" });
  };

  it("puts one nail back and leaves the others where they were dragged", () => {
    const nails = scrambled();
    const next = restoreNails(nails, start, "index");
    assert.deepEqual(next.index.geometry, defaultGeometryFor("index", W, H));
    for (const id of others("index")) assert.equal(next[id], nails[id], `${id} stays dragged`);
  });

  it("keeps the colour when a nail is put back", () => {
    const next = restoreNails(scrambled(), start, "index");
    assert.equal(next.index.style.colorId, "cherry-red");
    assert.equal(next.index.style.finishId, "glitter");
  });

  it("puts all five back and still keeps their looks", () => {
    const next = restoreNails(scrambled(), start, null);
    for (const id of NAIL_IDS) {
      assert.deepEqual(next[id].geometry, defaultGeometryFor(id, W, H));
      assert.equal(next[id].style.colorId, "cherry-red");
    }
  });

  it("lands on exactly the same state as a fresh start", () => {
    const next = restoreNails(setStyle(scrambled(), null, defaultStyle()), start, null);
    assert.deepEqual(next, fresh());
  });

  it("goes back to where the detector put them, not to the first guess", () => {
    const found = {} as Record<NailId, NailGeometry>;
    for (const id of NAIL_IDS) found[id] = { ...start[id], cx: 111, cy: 222 };

    const placed = placeAll(fresh(), found);
    const dragged = updateGeometry(placed, "ring", { ...placed.ring.geometry, cx: 900 });
    const back = restoreNails(dragged, found, "ring");
    assert.equal(back.ring.geometry.cx, 111, "back to the detected spot");
  });
});

describe("placing from the hand detector", () => {
  it("takes every found nail but keeps the looks", () => {
    const nails = setStyle(fresh(), null, { colorId: "cherry-red" });
    const found = {} as Record<NailId, NailGeometry>;
    for (const id of NAIL_IDS) found[id] = { ...nails[id].geometry, cx: 1, cy: 2 };

    const next = placeAll(nails, found);
    for (const id of NAIL_IDS) {
      assert.equal(next[id].geometry.cx, 1);
      assert.equal(next[id].style.colorId, "cherry-red");
    }
  });
});

describe("describing the set", () => {
  it("calls out the odd nail as the accent", () => {
    const nails = setStyle(fresh(), "ring", { colorId: "cherry-red" });
    const { style, accents } = mainStyle(nails);
    assert.equal(style.colorId, "milky-nude");
    assert.deepEqual(accents, ["ring"]);
  });

  it("reports no accent when every nail matches", () => {
    const { accents } = mainStyle(fresh());
    assert.deepEqual(accents, []);
  });

  it("does not invent a main colour when all five differ", () => {
    let nails = fresh();
    const colors = ["a", "b", "c", "d", "e"];
    NAIL_IDS.forEach((id, i) => {
      nails = setStyle(nails, id, { colorId: colors[i] });
    });
    assert.deepEqual(mainStyle(nails).accents, []);
  });
});

describe("sizing", () => {
  it("makes all five bigger at once when no nail is picked", () => {
    const next = sizeNails(fresh(), start, null, 1.5);
    for (const id of NAIL_IDS) near(sizeFactorOf(next[id].geometry, start[id]), 1.5, id);
  });

  it("keeps the thumb bigger than the little finger", () => {
    const next = sizeNails(fresh(), start, null, 1.5);
    assert.ok(next.thumb.geometry.halfWidth > next.pinky.geometry.halfWidth);
  });

  it("sizes only the nail that is picked", () => {
    const nails = fresh();
    const next = sizeNails(nails, start, "ring", 1.6);
    near(sizeFactorOf(next.ring.geometry, start.ring), 1.6);
    for (const id of others("ring")) assert.equal(next[id], nails[id], `${id} untouched`);
  });

  it("never moves a nail while sizing it", () => {
    const nails = fresh();
    const next = sizeNails(nails, start, null, 0.7);
    for (const id of NAIL_IDS) {
      assert.equal(next[id].geometry.cx, nails[id].geometry.cx, id);
      assert.equal(next[id].geometry.cy, nails[id].geometry.cy, id);
      assert.equal(next[id].geometry.angle, nails[id].geometry.angle, id);
    }
  });

  it("keeps the colours", () => {
    const nails = setStyle(fresh(), null, { colorId: "cherry-red" });
    const next = sizeNails(nails, start, null, 1.2);
    for (const id of NAIL_IDS) assert.equal(next[id].style.colorId, "cherry-red");
  });

  it("does not drift when the slider is dragged back and forth", () => {
    let nails = fresh();
    for (const factor of [1.4, 0.8, 1.9, 0.6, 1]) nails = sizeNails(nails, start, null, factor);
    for (const id of NAIL_IDS) near(sizeFactorOf(nails[id].geometry, start[id]), 1, id);
  });
});

describe("shaping", () => {
  it("shapes all five when no nail is picked", () => {
    const next = shapeNails(fresh(), null, "square");
    for (const id of NAIL_IDS) assert.equal(shapeIdOf(next[id].geometry), "square", id);
  });

  it("shapes only the nail that is picked", () => {
    const nails = fresh();
    const next = shapeNails(nails, "ring", "almond");
    assert.equal(shapeIdOf(next.ring.geometry), "almond");
    for (const id of others("ring")) assert.equal(next[id], nails[id], `${id} untouched`);
  });

  it("never moves a nail while shaping it", () => {
    const nails = fresh();
    const next = shapeNails(nails, null, "round");
    for (const id of NAIL_IDS) {
      assert.equal(next[id].geometry.cx, nails[id].geometry.cx, id);
      assert.equal(next[id].geometry.cy, nails[id].geometry.cy, id);
    }
  });
});

describe("turning", () => {
  it("turns all five when no nail is picked", () => {
    const nails = fresh();
    const next = turnNails(nails, null, 6);
    for (const id of NAIL_IDS) {
      near(next[id].geometry.angle, nails[id].geometry.angle + (6 * Math.PI) / 180, id);
    }
  });

  it("turns only the nail that is picked", () => {
    const nails = fresh();
    const next = turnNails(nails, "thumb", 6);
    for (const id of others("thumb")) assert.equal(next[id], nails[id], `${id} untouched`);
  });

  it("never moves or resizes a nail while turning it", () => {
    const nails = fresh();
    const next = turnNails(nails, null, -12);
    for (const id of NAIL_IDS) {
      assert.equal(next[id].geometry.cx, nails[id].geometry.cx, id);
      assert.equal(next[id].geometry.halfWidth, nails[id].geometry.halfWidth, id);
    }
  });
});

function near(actual: number, expected: number, message?: string) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ""} ${actual} != ${expected}`);
}

describe("length", () => {
  it("lengthens all five when no nail is picked", () => {
    const next = lengthNails(fresh(), null, "long");
    for (const id of NAIL_IDS) assert.equal(lengthIdOf(next[id].geometry), "long", id);
  });

  it("lengthens only the nail that is picked", () => {
    const nails = fresh();
    const next = lengthNails(nails, "ring", "extra");
    assert.equal(lengthIdOf(next.ring.geometry), "extra");
    for (const id of others("ring")) assert.equal(next[id], nails[id], `${id} untouched`);
  });

  it("never moves a nail or changes its width while lengthening it", () => {
    const nails = fresh();
    const next = lengthNails(nails, null, "extra");
    for (const id of NAIL_IDS) {
      assert.equal(next[id].geometry.cx, nails[id].geometry.cx, id);
      assert.equal(next[id].geometry.cy, nails[id].geometry.cy, id);
      assert.equal(next[id].geometry.halfWidth, nails[id].geometry.halfWidth, id);
      assert.equal(next[id].geometry.lenCuticle, nails[id].geometry.lenCuticle, id);
      assert.ok(reachOf(next[id].geometry) > reachOf(nails[id].geometry), id);
    }
  });

  it("keeps the shape and the colour", () => {
    let nails = setStyle(fresh(), null, { colorId: "cherry-red" });
    nails = shapeNails(nails, null, "stiletto");
    const next = lengthNails(nails, null, "extra");
    for (const id of NAIL_IDS) {
      assert.equal(shapeIdOf(next[id].geometry), "stiletto", id);
      assert.equal(next[id].style.colorId, "cherry-red", id);
    }
  });

  it("can be set and put back without drifting", () => {
    let nails = fresh();
    for (const id of ["extra", "short", "long", "natural"] as const) nails = lengthNails(nails, null, id);
    assert.deepEqual(nails.middle.geometry, fresh().middle.geometry);
  });
});
