import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { between, hashSeed, randomFor, seededRandom } from "./renderer/rng.ts";
import { blurAlpha } from "./renderer/blur.ts";

/** Builds an RGBA block with one alpha value everywhere. */
function solid(width: number, height: number, alpha: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = 255;
    pixels[i * 4 + 1] = 255;
    pixels[i * 4 + 2] = 255;
    pixels[i * 4 + 3] = alpha;
  }
  return pixels;
}

const alphaAt = (pixels: Uint8ClampedArray, width: number, x: number, y: number) =>
  pixels[(y * width + x) * 4 + 3];

const totalAlpha = (pixels: Uint8ClampedArray) => {
  let sum = 0;
  for (let i = 3; i < pixels.length; i += 4) sum += pixels[i];
  return sum;
};

describe("repeatable randomness", () => {
  it("gives the same run of numbers for the same seed", () => {
    const a = seededRandom(1234);
    const b = seededRandom(1234);
    for (let i = 0; i < 50; i++) assert.equal(a(), b(), `draw ${i}`);
  });

  it("gives different runs for different seeds", () => {
    const a = seededRandom(1);
    const b = seededRandom(2);
    const same = Array.from({ length: 20 }, () => a() === b()).filter(Boolean).length;
    assert.ok(same < 3, "two seeds should not track each other");
  });

  it("stays between zero and one", () => {
    const random = seededRandom(99);
    for (let i = 0; i < 1000; i++) {
      const value = random();
      assert.ok(value >= 0 && value < 1, `out of range: ${value}`);
    }
  });

  it("sparkles the same nail the same way every time", () => {
    const a = randomFor("ring", "glitter");
    const b = randomFor("ring", "glitter");
    for (let i = 0; i < 10; i++) assert.equal(a(), b());
  });

  it("sparkles different nails differently", () => {
    const ring = randomFor("ring", "glitter");
    const index = randomFor("index", "glitter");
    assert.notEqual(ring(), index());
  });

  it("gives the same finish on one nail a different pattern from another finish", () => {
    assert.notEqual(hashSeed("ring:glitter"), hashSeed("ring:shimmer"));
  });

  it("keeps a bounded draw inside its bounds", () => {
    const random = seededRandom(7);
    for (let i = 0; i < 200; i++) {
      const value = between(random, 2, 5);
      assert.ok(value >= 2 && value <= 5, `out of range: ${value}`);
    }
  });
});

describe("edge softening", () => {
  it("leaves a fully solid shape solid", () => {
    const pixels = solid(16, 16, 255);
    blurAlpha(pixels, 16, 16, 2);
    for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 255, "no fading inside the nail");
  });

  it("leaves an empty shape empty", () => {
    const pixels = solid(16, 16, 0);
    blurAlpha(pixels, 16, 16, 2);
    for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 0);
  });

  it("does nothing at all when asked for no softening", () => {
    const pixels = solid(8, 8, 128);
    pixels[3] = 255;
    const before = Array.from(pixels);
    blurAlpha(pixels, 8, 8, 0);
    assert.deepEqual(Array.from(pixels), before);
  });

  it("never touches the colours", () => {
    const width = 12;
    const pixels = solid(width, width, 0);
    alphaSet(pixels, width, 6, 6, 255);
    blurAlpha(pixels, width, width, 2);
    for (let i = 0; i < pixels.length; i += 4) {
      assert.equal(pixels[i], 255, "red untouched");
      assert.equal(pixels[i + 1], 255, "green untouched");
      assert.equal(pixels[i + 2], 255, "blue untouched");
    }
  });

  it("spreads a hard edge into a gentle ramp", () => {
    const width = 20;
    const height = 4;
    const pixels = solid(width, height, 0);
    for (let y = 0; y < height; y++) {
      for (let x = 10; x < width; x++) alphaSet(pixels, width, x, y, 255);
    }
    blurAlpha(pixels, width, height, 2);

    const row = Array.from({ length: width }, (_, x) => alphaAt(pixels, width, x, 1));
    assert.equal(row[0], 0, "still empty far from the edge");
    assert.equal(row[width - 1], 255, "still solid far inside");
    const rampWidth = row.filter((value) => value > 0 && value < 255).length;
    assert.ok(rampWidth >= 4, `edge should be soft, saw ${rampWidth} steps`);
    for (let x = 1; x < width; x++) assert.ok(row[x] >= row[x - 1], "the ramp only ever climbs");
  });

  it("softens a shape evenly on both sides", () => {
    const width = 21;
    const pixels = solid(width, 1, 0);
    for (let x = 8; x <= 12; x++) alphaSet(pixels, width, x, 0, 255);
    blurAlpha(pixels, width, 1, 2);

    for (let offset = 1; offset <= 8; offset++) {
      assert.equal(
        alphaAt(pixels, width, 10 - offset, 0),
        alphaAt(pixels, width, 10 + offset, 0),
        `same softness ${offset} pixels either side`,
      );
    }
  });

  it("keeps roughly as much shape as it started with", () => {
    const width = 40;
    const pixels = solid(width, width, 0);
    for (let y = 12; y < 28; y++) {
      for (let x = 12; x < 28; x++) alphaSet(pixels, width, x, y, 255);
    }
    const before = totalAlpha(pixels);
    blurAlpha(pixels, width, width, 3);
    const after = totalAlpha(pixels);
    const drift = Math.abs(after - before) / before;
    assert.ok(drift < 0.05, `shape should not shrink or grow much, drifted ${(drift * 100).toFixed(1)}%`);
  });

  it("never produces an impossible transparency", () => {
    const width = 24;
    const pixels = solid(width, width, 0);
    for (let i = 0; i < width * width; i++) pixels[i * 4 + 3] = (i * 37) % 256;
    blurAlpha(pixels, width, width, 3);
    for (let i = 3; i < pixels.length; i += 4) {
      assert.ok(pixels[i] >= 0 && pixels[i] <= 255, `out of range: ${pixels[i]}`);
    }
  });

  it("gives the same answer every time", () => {
    const build = () => {
      const pixels = solid(18, 18, 0);
      for (let i = 0; i < 18 * 18; i++) pixels[i * 4 + 3] = (i * 13) % 256;
      return pixels;
    };
    const a = build();
    const b = build();
    blurAlpha(a, 18, 18, 2);
    blurAlpha(b, 18, 18, 2);
    assert.deepEqual(Array.from(a), Array.from(b));
  });
});

function alphaSet(
  pixels: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  value: number,
): void {
  pixels[(y * width + x) * 4 + 3] = value;
}
