import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SIZE,
  MIN_EXTENT,
  MIN_SIZE,
  axisOf,
  effectiveTipWidth,
  lengthIdOf,
  naturalV,
  reachOf,
  setLength,
  spanOf,
  boundingBox,
  containsPoint,
  imageToLocal,
  insetBy,
  lengthOf,
  localToImage,
  outlineSegments,
  halfWidthAt,
  setShape,
  setSizeFactor,
  shapeIdOf,
  sizeFactorOf,
  translate,
  turnBy,

  widthRatioOf,
} from "./geometry.ts";
import { SHAPES } from "./catalog/shapes.ts";
import type { NailGeometry, Point } from "./types.ts";

const base: NailGeometry = {
  cx: 200,
  cy: 300,
  angle: 0,
  halfWidth: 24,
  lenCuticle: 30,
  lenTip: 30,
  extend: 1,
  tipWidth: 0.42,
  tipRound: 1,
  cuticleCurve: 0.95,
};

const near = (actual: number, expected: number, message?: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, message ?? `${actual} != ${expected}`);
const nearPoint = (actual: Point, expected: Point, message?: string) => {
  near(actual.x, expected.x, `${message ?? ""} x`);
  near(actual.y, expected.y, `${message ?? ""} y`);
};

describe("moving a nail", () => {
  it("moves only the centre", () => {
    const moved = translate(base, 12, -7);
    assert.equal(moved.cx, 212);
    assert.equal(moved.cy, 293);
    assert.equal(moved.angle, base.angle);
    assert.equal(moved.halfWidth, base.halfWidth);
    assert.equal(moved.lenTip, base.lenTip);
    assert.equal(moved.lenCuticle, base.lenCuticle);
  });
});

describe("nail-local space", () => {
  it("anchors v at the cuticle and the tip, whichever way the nail points", () => {
    for (const angle of [0, 0.4, 1.9, -2.6]) {
      const geometry = { ...base, angle, lenCuticle: 20, lenTip: 34 };
      const axis = axisOf(geometry);
      nearPoint(
        localToImage(geometry, 0, 0),
        { x: geometry.cx - 20 * axis.x, y: geometry.cy - 20 * axis.y },
        `angle ${angle} cuticle`,
      );
      nearPoint(
        localToImage(geometry, 0, 1),
        { x: geometry.cx + 34 * axis.x, y: geometry.cy + 34 * axis.y },
        `angle ${angle} tip`,
      );
    }
  });

  it("round-trips a point back to the same place", () => {
    const geometry = { ...base, angle: 1.1, lenCuticle: 18, lenTip: 40 };
    for (const [u, v] of [
      [0, 0],
      [1, 0.5],
      [-0.4, 0.9],
      [0.25, 0.15],
    ]) {
      const local = imageToLocal(geometry, localToImage(geometry, u, v));
      near(local.u, u, "u");
      near(local.v, v, "v");
    }
  });

  it("keeps a design in the same spot on a big nail and a small one", () => {
    const big = { ...base, halfWidth: 60, lenCuticle: 40, lenTip: 40 };
    const small = { ...base, halfWidth: 15, lenCuticle: 10, lenTip: 10 };
    for (const geometry of [big, small]) {
      const local = imageToLocal(geometry, localToImage(geometry, 0.5, 0.75));
      near(local.u, 0.5);
      near(local.v, 0.75);
    }
  });
});

describe("no shear", () => {
  it("keeps a nail's real width and length when it is turned", () => {
    const upright = { ...base, halfWidth: 30, lenCuticle: 20, lenTip: 40 };
    const turned = turnBy(upright, 90);

    const measure = (geometry: NailGeometry) => ({
      width: Math.hypot(
        localToImage(geometry, 1, 0.5).x - localToImage(geometry, -1, 0.5).x,
        localToImage(geometry, 1, 0.5).y - localToImage(geometry, -1, 0.5).y,
      ),
      length: Math.hypot(
        localToImage(geometry, 0, 1).x - localToImage(geometry, 0, 0).x,
        localToImage(geometry, 0, 1).y - localToImage(geometry, 0, 0).y,
      ),
    });

    const a = measure(upright);
    const b = measure(turned);
    near(a.width, b.width, "width survives turning");
    near(a.length, b.length, "length survives turning");
    near(a.width, 60);
    near(a.length, 60);
  });

  it("points the axis the way the angle says", () => {
    nearPoint(axisOf({ ...base, angle: 0 }), { x: 0, y: -1 });
    nearPoint(axisOf({ ...base, angle: Math.PI / 2 }), { x: 1, y: 0 });
  });
});

describe("turning a nail", () => {
  it("changes nothing but the direction", () => {
    const turned = turnBy(base, 15);
    assert.equal(turned.cx, base.cx);
    assert.equal(turned.cy, base.cy);
    assert.equal(turned.halfWidth, base.halfWidth);
    assert.equal(turned.lenTip, base.lenTip);
    assert.equal(turned.lenCuticle, base.lenCuticle);
    near(turned.angle, base.angle + Math.PI / 12);
  });

  it("comes back to where it was after turning both ways", () => {
    near(turnBy(turnBy(base, 6), -6).angle, base.angle);
  });
});

describe("sizing a nail", () => {
  it("reads as its starting size until it is changed", () => {
    near(sizeFactorOf(base, base), 1);
  });

  it("goes to the size asked for, and back again without drifting", () => {
    for (const factor of [0.7, 1, 1.4, 1.85]) {
      const sized = setSizeFactor(base, base, factor);
      near(sizeFactorOf(sized, base), factor, `factor ${factor}`);
      // Sliding away and back must land exactly where it began.
      near(lengthOf(setSizeFactor(sized, base, 1)), lengthOf(base), `factor ${factor} returns`);
    }
  });

  it("does not drift when set over and over", () => {
    let geometry = base;
    for (let i = 0; i < 40; i++) {
      geometry = setSizeFactor(geometry, base, 1.3);
    }
    near(sizeFactorOf(geometry, base), 1.3);
  });

  it("keeps the nail's middle, direction and proportions", () => {
    const sized = setSizeFactor(base, base, 1.6);
    assert.equal(sized.cx, base.cx);
    assert.equal(sized.cy, base.cy);
    assert.equal(sized.angle, base.angle);
    near(widthRatioOf(sized), widthRatioOf(base), "still the same shape");
  });

  it("refuses to go smaller or bigger than the slider allows", () => {
    near(sizeFactorOf(setSizeFactor(base, base, 0.01), base), MIN_SIZE);
    near(sizeFactorOf(setSizeFactor(base, base, 99), base), MAX_SIZE);
  });

  it("never collapses a nail to nothing", () => {
    const tiny = { ...base, halfWidth: MIN_EXTENT, lenCuticle: MIN_EXTENT, lenTip: MIN_EXTENT };
    const sized = setSizeFactor(tiny, tiny, MIN_SIZE);
    assert.ok(sized.halfWidth >= MIN_EXTENT);
    assert.ok(sized.lenTip >= MIN_EXTENT);
  });
});

describe("shaping a nail", () => {
  it("wears the shape it was given", () => {
    for (const shape of SHAPES) {
      assert.equal(shapeIdOf(setShape(base, shape.id)), shape.id, shape.name);
    }
  });

  it("does not move the nail or change how long it is", () => {
    for (const shape of SHAPES) {
      const shaped = setShape(base, shape.id);
      assert.equal(shaped.cx, base.cx);
      assert.equal(shaped.cy, base.cy);
      assert.equal(shaped.angle, base.angle);
      near(lengthOf(shaped), lengthOf(base), shape.name);
    }
  });

  it("gives a square nail a far wider end than a stiletto", () => {
    assert.ok(setShape(base, "square").tipWidth > setShape(base, "stiletto").tipWidth * 5);
  });

  it("cuts a square nail straight across and rounds a round one", () => {
    assert.ok(setShape(base, "round").tipRound > setShape(base, "square").tipRound * 5);
  });

  it("keeps every shape on the same nail bed, because the finger decides that", () => {
    const widths = SHAPES.map((shape) => setShape(base, shape.id).halfWidth);
    assert.equal(Math.max(...widths), Math.min(...widths));
  });

  it("can be sized after shaping without losing the shape", () => {
    const shaped = setShape(base, "square");
    const sized = setSizeFactor(shaped, base, 1.5);
    assert.equal(shapeIdOf(sized), "square");
    near(sizeFactorOf(sized, base), 1.5);
  });
});

describe("outline", () => {
  it("is a closed ring of points", () => {
    const { points } = outlineSegments(base);
    assert.ok(points.length > 40, "enough points to look smooth");
    for (const point of points) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), "no stray values");
    }
  });

  it("is symmetrical about the middle of the nail", () => {
    const { points } = outlineSegments(base);
    let widest = 0;
    let leftMost = 0;
    for (const point of points) {
      const { u } = imageToLocal(base, point);
      widest = Math.max(widest, u);
      leftMost = Math.min(leftMost, u);
    }
    near(widest, -leftMost, "as wide one way as the other");
  });

  it("never reaches past the end of the nail or behind the cuticle", () => {
    for (const shape of SHAPES) {
      for (const length of ["natural", "medium", "extra"] as const) {
        const g = setLength(setShape(base, shape.id), length);
        for (const point of outlineSegments(g).points) {
          const { v } = imageToLocal(g, point);
          assert.ok(v <= 1.0001, `${shape.name} ${length} stays within the tip`);
          assert.ok(v >= -0.08, `${shape.name} ${length} stays off the knuckle`);
        }
      }
    }
  });

  it("is wide where it meets the cuticle, as a real nail is", () => {
    // It used to come to a point at the cuticle, which no nail does.
    const atCuticle = halfWidthAt(base, 0);
    assert.ok(atCuticle > 0.7, `cuticle width ${atCuticle} should be most of the nail`);
    assert.ok(atCuticle < 1, "but still narrower than the widest point");
  });

  it("ends in a flat edge when square and a point when stiletto", () => {
    assert.ok(halfWidthAt(setShape(base, "square"), 0.995) > 0.7, "square is cut across");
    const point = setLength(setShape(base, "stiletto"), "extra");
    assert.ok(halfWidthAt(point, 0.995) < 0.12, "stiletto comes to a point");
  });

  it("is widest somewhere in the middle, never at either end", () => {
    for (const shape of SHAPES) {
      const g = setShape(base, shape.id);
      let best = 0;
      let bestV = 0;
      for (let i = 0; i <= 100; i++) {
        const width = halfWidthAt(g, i / 100);
        if (width > best) {
          best = width;
          bestV = i / 100;
        }
      }
      assert.ok(bestV > 0.1 && bestV < 0.95, `${shape.name} widest at ${bestV}`);
      near(best, 1, `${shape.name} reaches full width`);
    }
  });

  it("stays inside its own bounding box", () => {
    const geometry = { ...base, angle: 0.9 };
    const box = boundingBox(geometry);
    for (const point of outlineSegments(geometry).points) {
      assert.ok(point.x >= box.x - 1e-9 && point.x <= box.x + box.width + 1e-9, "x inside");
      assert.ok(point.y >= box.y - 1e-9 && point.y <= box.y + box.height + 1e-9, "y inside");
    }
  });

  it("pads the box outwards on every side", () => {
    const tight = boundingBox(base);
    const padded = boundingBox(base, 5);
    near(padded.x, tight.x - 5);
    near(padded.width, tight.width + 10);
  });
});

describe("inset", () => {
  it("shrinks every edge and pulls the cuticle in hardest", () => {
    const smaller = insetBy(base, 2);
    assert.equal(smaller.halfWidth, 22);
    assert.equal(smaller.lenTip, 28);
    assert.ok(smaller.lenCuticle < 28, "cuticle comes in further than the tip");
    assert.equal(smaller.angle, base.angle, "inset must not turn the nail");
    assert.equal(smaller.cx, base.cx);
  });

  it("never turns a nail inside out", () => {
    const crushed = insetBy(base, 1000);
    assert.ok(crushed.halfWidth > 0);
    assert.ok(crushed.lenTip > 0);
    assert.ok(crushed.lenCuticle > 0);
  });
});

describe("hit testing", () => {
  it("knows the middle of the nail from well outside it", () => {
    assert.equal(containsPoint(base, { x: 200, y: 300 }), true, "centre");
    assert.equal(containsPoint(base, { x: 200, y: 900 }), false, "far below");
    assert.equal(containsPoint(base, { x: 400, y: 300 }), false, "far to the side");
  });

  it("follows the nail when it is turned", () => {
    const turned = turnBy(base, 90);
    assert.equal(containsPoint(turned, localToImage(turned, 0, 1.2)), false);
    assert.equal(containsPoint(turned, localToImage(turned, 0, 0.9)), true);
  });

  it("grows its reach when the nail is made bigger", () => {
    const far = localToImage(base, 0, 1.4);
    assert.equal(containsPoint(base, far), false, "out of reach at the starting size");
    assert.equal(containsPoint(setSizeFactor(base, base, 1.8), far), true, "reachable once bigger");
  });
});

describe("length", () => {
  it("starts at the customer's own length", () => {
    assert.equal(lengthIdOf(base), "natural");
    near(naturalV(base), 1, "the whole nail is their own");
  });

  it("wears the length it was given", () => {
    for (const id of ["natural", "short", "medium", "long", "extra"] as const) {
      assert.equal(lengthIdOf(setLength(base, id)), id, id);
    }
  });

  it("only ever grows forward, never back over the cuticle", () => {
    const long = setLength(base, "extra");
    assert.equal(long.cx, base.cx);
    assert.equal(long.cy, base.cy);
    assert.equal(long.lenCuticle, base.lenCuticle, "the cuticle end does not move");
    assert.equal(long.halfWidth, base.halfWidth, "and it does not get wider");
    assert.ok(reachOf(long) > reachOf(base) * 3);
  });

  it("knows how much of a long nail is really theirs", () => {
    const long = setLength(base, "extra");
    assert.ok(naturalV(long) < 0.5, "most of an extra-long nail is extension");
    assert.ok(naturalV(long) > 0.2);
    // The real nail's own length is unchanged; only the reach grew.
    near(naturalV(long) * spanOf(long), lengthOf(long));
  });

  it("puts the cuticle at 0 and the very end at 1 however long it is", () => {
    for (const id of ["natural", "long", "extra"] as const) {
      const g = setLength(base, id);
      const axis = axisOf(g);
      nearPoint(
        localToImage(g, 0, 0),
        { x: g.cx - g.lenCuticle * axis.x, y: g.cy - g.lenCuticle * axis.y },
        `${id} cuticle`,
      );
      nearPoint(
        localToImage(g, 0, 1),
        { x: g.cx + reachOf(g) * axis.x, y: g.cy + reachOf(g) * axis.y },
        `${id} end`,
      );
    }
  });

  it("cannot be filed to a point when it is short", () => {
    // There is no room for the sides to converge on a short nail, so every
    // shape sits blunter than its name until it has some length.
    const shortPoint = effectiveTipWidth(setShape(setLength(base, "natural"), "stiletto"));
    const longPoint = effectiveTipWidth(setShape(setLength(base, "extra"), "stiletto"));
    assert.ok(shortPoint > longPoint * 2, `short ${shortPoint} vs long ${longPoint}`);
    assert.ok(longPoint < 0.12, "a long stiletto really is a point");
  });

  it("still keeps the shape it was given at every length", () => {
    for (const id of ["natural", "medium", "extra"] as const) {
      assert.equal(shapeIdOf(setLength(setShape(base, "coffin"), id)), "coffin", id);
    }
  });
});
