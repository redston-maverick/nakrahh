/**
 * Does a hand's landmarks put nails on its nails?
 *
 * The detector itself needs a browser, but everything after it is arithmetic on
 * twenty-one points. This feeds it a hand drawn by hand — an open palm, fingers
 * up, taken from where MediaPipe puts its landmarks on one — and checks each
 * nail lands on the last segment of its own finger.
 *
 * Without this the only way to tell a placement bug from a bad detection was to
 * look at a photograph and squint.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nailsFromLandmarks, type Landmark } from "./hand-detection.ts";
import { localToImage, naturalV } from "./geometry.ts";
import { NAIL_IDS, type NailGeometry, type NailId, type WorkingImage } from "./types.ts";

const IMAGE = { canvas: null as never, width: 1000, height: 1400 } satisfies WorkingImage;

/** MediaPipe's landmark order: wrist, then thumb, index, middle, ring, little. */
const UPRIGHT_HAND: Landmark[] = [
  { x: 0.5, y: 0.95 }, // 0  wrist
  { x: 0.36, y: 0.8 }, // 1  thumb cmc
  { x: 0.3, y: 0.72 }, // 2  thumb mcp
  { x: 0.26, y: 0.64 }, // 3  thumb ip
  { x: 0.23, y: 0.58 }, // 4  thumb tip
  { x: 0.42, y: 0.55 }, // 5  index mcp
  { x: 0.4, y: 0.42 }, // 6  index pip
  { x: 0.39, y: 0.33 }, // 7  index dip
  { x: 0.385, y: 0.26 }, // 8  index tip
  { x: 0.5, y: 0.53 }, // 9  middle mcp
  { x: 0.5, y: 0.39 }, // 10 middle pip
  { x: 0.5, y: 0.29 }, // 11 middle dip
  { x: 0.5, y: 0.22 }, // 12 middle tip
  { x: 0.58, y: 0.55 }, // 13 ring mcp
  { x: 0.59, y: 0.42 }, // 14 ring pip
  { x: 0.6, y: 0.33 }, // 15 ring dip
  { x: 0.605, y: 0.27 }, // 16 ring tip
  { x: 0.65, y: 0.6 }, // 17 little mcp
  { x: 0.67, y: 0.5 }, // 18 little pip
  { x: 0.68, y: 0.43 }, // 19 little dip
  { x: 0.685, y: 0.38 }, // 20 little tip
];

/** Which landmark is each finger's last knuckle and tip. */
const ENDS: Record<NailId, [number, number]> = {
  thumb: [3, 4],
  index: [7, 8],
  middle: [11, 12],
  ring: [15, 16],
  pinky: [19, 20],
};

function pixel(index: number) {
  return { x: UPRIGHT_HAND[index].x * IMAGE.width, y: UPRIGHT_HAND[index].y * IMAGE.height };
}

/** Where the painted nail starts and ends, in photo pixels. */
function ends(geometry: NailGeometry) {
  return {
    cuticle: localToImage(geometry, 0, 0),
    tip: localToImage(geometry, 0, naturalV(geometry)),
  };
}

const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("placing nails from hand landmarks", () => {
  const nails = nailsFromLandmarks(UPRIGHT_HAND, IMAGE);
  assert.ok(nails, "an open hand should produce nails");

  for (const id of NAIL_IDS) {
    const [jointIndex, tipIndex] = ENDS[id];
    const joint = pixel(jointIndex);
    const fingertip = pixel(tipIndex);
    const bone = gap(joint, fingertip);
    const { cuticle, tip } = ends(nails[id]);

    it(`${id}: the free edge sits at the fingertip`, () => {
      assert.ok(
        gap(tip, fingertip) < bone * 0.25,
        `${id} free edge is ${(gap(tip, fingertip) / bone).toFixed(2)} bones from the fingertip`,
      );
    });

    it(`${id}: the cuticle sits past the last knuckle`, () => {
      // Between the knuckle and the fingertip, nearer the knuckle: that is where
      // a nail begins. Outside that span it is on the wrong bone entirely.
      const alongFromJoint = gap(cuticle, joint) / bone;
      assert.ok(
        alongFromJoint < 0.55,
        `${id} cuticle is ${alongFromJoint.toFixed(2)} bones past the knuckle`,
      );
      assert.ok(
        gap(cuticle, fingertip) < bone * 1.1,
        `${id} cuticle is further from the fingertip than the knuckle is`,
      );
    });

    it(`${id}: the nail points the way the finger does`, () => {
      const fingerAngle = Math.atan2(fingertip.x - joint.x, -(fingertip.y - joint.y));
      let off = nails[id].angle - fingerAngle;
      while (off > Math.PI) off -= 2 * Math.PI;
      while (off < -Math.PI) off += 2 * Math.PI;
      assert.ok(Math.abs(off) < 0.02, `${id} is ${off.toFixed(3)} rad off its finger`);
    });

    it(`${id}: the nail is narrower than it is long`, () => {
      const geometry = nails[id];
      const length = geometry.lenCuticle + geometry.lenTip;
      assert.ok(
        geometry.halfWidth * 2 < length * 1.2,
        `${id} is ${((geometry.halfWidth * 2) / length).toFixed(2)} times as wide as long`,
      );
    });
  }

  it("refuses landmarks that are not a hand", () => {
    const scattered = UPRIGHT_HAND.map((_, i) => ({
      x: ((i * 37) % 100) / 100,
      y: ((i * 61) % 100) / 100,
    }));
    assert.equal(nailsFromLandmarks(scattered, IMAGE), null);
  });

  it("refuses a short list of points", () => {
    assert.equal(nailsFromLandmarks(UPRIGHT_HAND.slice(0, 12), IMAGE), null);
  });
});
