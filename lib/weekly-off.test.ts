import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isClosed } from "./weekly-off.ts";

const TODAY = "2026-10-02";

describe("off days", () => {
  it("closes only the date that was marked", () => {
    assert.equal(isClosed("2026-10-06", TODAY, ["2026-10-06"]), true);
    assert.equal(isClosed("2026-10-13", TODAY, ["2026-10-06"]), false); // a week later: not repeated
    assert.equal(isClosed("2026-10-02", TODAY, ["2026-10-02"]), true);
  });
  it("leaves past days alone", () => {
    assert.equal(isClosed("2026-09-29", TODAY, ["2026-09-29"]), false);
  });
  it("closes nothing when no day is marked", () => {
    assert.equal(isClosed("2026-10-06", TODAY, []), false);
  });
});
