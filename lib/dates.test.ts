import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, daysBetween, endOfMonth, fromISO, isISODate, monthGrid, startOfWeek, toISO, weekDays, formatWeekRange, formatLong, formatFull } from "./dates.ts";

describe("dates", () => {
  it("round-trips local dates without timezone drift", () => {
    assert.equal(toISO(fromISO("2026-09-13")), "2026-09-13");
    assert.equal(toISO(fromISO("2026-01-01")), "2026-01-01");
    assert.equal(fromISO("2026-09-13").getHours(), 0);
  });
  it("adds days and months across boundaries", () => {
    assert.equal(addDays("2026-09-30", 1), "2026-10-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
    assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  });
  it("weeks start on Monday", () => {
    assert.equal(startOfWeek("2026-09-13"), "2026-09-07"); // Sunday → previous Monday
    assert.equal(startOfWeek("2026-09-07"), "2026-09-07");
    assert.deepEqual(weekDays("2026-09-09").at(-1), "2026-09-13");
  });
  it("month grid covers whole weeks", () => {
    const grid = monthGrid("2026-09-13");
    assert.equal(grid[0], "2026-08-31");
    assert.equal(grid.at(-1), "2026-10-04");
    assert.equal(grid.length % 7, 0);
    assert.equal(endOfMonth("2026-02-10"), "2026-02-28");
    assert.equal(daysBetween("2026-09-01", "2026-09-30"), 30);
  });
  it("crosses year boundaries and leap years", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(startOfWeek("2027-01-01"), "2026-12-28"); // Friday → the Monday before, last year
    assert.equal(addMonths("2026-12-31", 2), "2027-02-28");
    assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
    assert.equal(endOfMonth("2028-02-10"), "2028-02-29");
    const december = monthGrid("2026-12-15");
    assert.equal(december[0], "2026-11-30");
    assert.equal(december.at(-1), "2027-01-03");
    assert.equal(formatWeekRange("2026-12-30"), "28 Dec – 3 Jan");
    assert.equal(daysBetween("2026-12-25", "2027-01-05"), 12);
  });
  it("validates and formats", () => {
    assert.equal(isISODate("2026-02-30"), false);
    assert.equal(isISODate("2026-02-28"), true);
    assert.equal(formatLong("2026-09-13"), "Sunday 13 September");
    assert.equal(formatFull("2026-09-13"), "Sunday 13 September 2026");
    assert.equal(formatWeekRange("2026-09-13"), "7 – 13 September");
    assert.equal(formatWeekRange("2026-09-30"), "28 Sept – 4 Oct");
  });
});
