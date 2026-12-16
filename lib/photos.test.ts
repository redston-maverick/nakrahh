import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { BookingPhoto } from "./photos.ts";
import {
  MAX_BYTES,
  PHOTO_LIMIT,
  formatBytes,
  hasRoom,
  photoPath,
} from "./photos.ts";

const photo = (id: string): BookingPhoto => ({
  id,
  appointmentId: "b1",
  path: photoPath("b1", id),
  bytes: 240_000,
  createdAt: "2026-09-21T10:00:00Z",
});

describe("where a photo is kept", () => {
  it("puts every photo of a booking in that booking's own folder", () => {
    assert.equal(photoPath("b1", "p1"), "b1/p1.jpg");
    assert.equal(photoPath("b1", "p2").startsWith("b1/"), true);
  });
});

describe("the limits that keep this free", () => {
  it("allows two photos per booking and no more", () => {
    assert.equal(PHOTO_LIMIT, 2);
    assert.equal(hasRoom([]), true);
    assert.equal(hasRoom([photo("p1")]), true);
    assert.equal(hasRoom([photo("p1"), photo("p2")]), false);
  });

  it("caps a photo well under the free plan's file size", () => {
    assert.equal(MAX_BYTES, 512_000);
  });
});

describe("sizes on screen", () => {
  it("reads in whole kilobytes, and megabytes once it is silly", () => {
    assert.equal(formatBytes(240_000), "240 KB");
    assert.equal(formatBytes(999_000), "999 KB");
    assert.equal(formatBytes(4_200_000), "4.2 MB");
  });
});
