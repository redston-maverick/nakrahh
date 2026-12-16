import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { comparisonLabel, comparisonWindow, periodOf, shiftPeriod, throughDay } from "./periods.ts";

describe("periods", () => {
  it("finds the week (Monday to Sunday) and the month around a date", () => {
    assert.deepEqual(periodOf("week", "2026-10-25"), { kind: "week", start: "2026-10-19", end: "2026-10-25" });
    assert.deepEqual(periodOf("week", "2027-01-01"), { kind: "week", start: "2026-12-28", end: "2027-01-03" });
    assert.deepEqual(periodOf("month", "2028-02-10"), { kind: "month", start: "2028-02-01", end: "2028-02-29" });
  });

  it("steps back and forward", () => {
    assert.equal(shiftPeriod(periodOf("week", "2026-10-21"), -1).start, "2026-10-12");
    assert.equal(shiftPeriod(periodOf("month", "2027-01-10"), -1).start, "2026-12-01");
    assert.equal(shiftPeriod(periodOf("month", "2026-12-10"), 1).start, "2027-01-01");
  });

  it("counts up to today while a period runs, and all of it once it is over", () => {
    assert.equal(throughDay(periodOf("month", "2026-10-25"), "2026-10-25"), "2026-10-25");
    assert.equal(throughDay(periodOf("month", "2026-09-10"), "2026-10-25"), "2026-09-30");
  });

  it("compares with the same stretch of the period before", () => {
    const week = periodOf("week", "2026-10-21");
    assert.deepEqual(comparisonWindow(week, "2026-10-21"), { start: "2026-10-12", end: "2026-10-14" });
    assert.deepEqual(comparisonWindow(week, week.end), { start: "2026-10-12", end: "2026-10-18" });
    assert.deepEqual(comparisonWindow(periodOf("month", "2026-10-25"), "2026-10-25"), { start: "2026-09-01", end: "2026-09-25" });
    assert.deepEqual(comparisonWindow(periodOf("month", "2026-03-31"), "2026-03-30"), { start: "2026-02-01", end: "2026-02-28" });
    assert.deepEqual(comparisonWindow(periodOf("month", "2026-10-01"), "2026-10-31"), { start: "2026-09-01", end: "2026-09-30" });
  });



  it("says when a comparison is only part of the way through", () => {
    assert.equal(comparisonLabel("week", true), "vs this time last week");
    assert.equal(comparisonLabel("month", false), "vs last month");
  });
});
