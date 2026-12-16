import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { summarize } from "./analytics.ts";
import { periodOf } from "./periods.ts";
import { parseTime } from "./scheduling.ts";

const t = parseTime;
const slot = (date: string, start: string, duration: number, client = "Someone", service: string | null = null) => ({
  date,
  start: t(start),
  end: t(start) + duration,
  client,
  service,
});

describe("analytics", () => {
  it("counts this period so far and the same stretch of the one before", () => {
    const week = periodOf("week", "2026-09-13");
    const s = summarize([slot("2026-09-08", "11:00", 60), slot("2026-09-13", "16:00", 90), slot("2026-09-01", "11:00", 30), slot("2026-09-05", "11:00", 30), slot("2026-09-14", "11:00", 30)], week, "2026-09-13");
    assert.equal(s.totalBookings, 2);
    assert.equal(s.previousTotal, 2);
    assert.equal(s.partial, false);
  });

  it("keeps bookings later than today out, and only counts them as still to come", () => {
    const week = periodOf("week", "2026-09-09");
    const s = summarize([slot("2026-09-08", "11:00", 60), slot("2026-09-11", "11:00", 60), slot("2026-09-12", "11:00", 60), slot("2026-09-01", "11:00", 60), slot("2026-09-04", "11:00", 60)], week, "2026-09-09");
    assert.equal(s.totalBookings, 1);
    assert.equal(s.ahead, 2);
    assert.equal(s.previousTotal, 1, "last Mon–Wed only");
    assert.equal(s.partial, true);
  });

  it("only compares when the period before had bookings", () => {
    const month = periodOf("month", "2026-09-20");
    assert.equal(summarize([slot("2026-09-10", "11:00", 60)], month, "2026-09-20").previousTotal, null, "an empty August is not compared with");
    assert.equal(summarize([slot("2026-09-10", "11:00", 60), slot("2026-08-12", "11:00", 60)], month, "2026-09-20").previousTotal, 1);
  });


  it("finds the busiest hours, merging adjacent ones", () => {
    const week = periodOf("week", "2026-09-13");
    const s = summarize([
      slot("2026-09-08", "16:00", 60), slot("2026-09-09", "16:30", 30),
      slot("2026-09-10", "17:00", 60), slot("2026-09-11", "17:15", 30),
      slot("2026-09-12", "11:00", 60),
    ], week, "2026-09-13");
    assert.equal(s.busiestHours, "4–6 PM");
    assert.equal(
      summarize([slot("2026-09-08", "11:00", 30), slot("2026-09-09", "11:30", 30), slot("2026-09-08", "13:00", 30), slot("2026-09-09", "13:15", 30)], week, "2026-09-13").busiestHours,
      "11 AM–12 PM, 1–2 PM",
    );
    assert.equal(summarize([slot("2026-09-08", "11:30", 30)], week, "2026-09-13").busiestHours, "11 AM–12 PM");
    assert.equal(summarize([slot("2026-09-08", "11:00", 60), slot("2026-09-08", "13:00", 60)], week, "2026-09-13").busiestHours, null, "two single bookings are not a peak");
    assert.equal(summarize([slot("2026-09-08", "11:00", 30), slot("2026-09-08", "13:00", 30), slot("2026-09-08", "15:00", 30)], week, "2026-09-13").busiestHours, null, "three-way tie");
    assert.equal(summarize([], week, "2026-09-13").busiestHours, null);
  });

  it("finds the busiest day, top service and returning clients", () => {
    const week = periodOf("week", "2026-09-13");
    const s = summarize([
      slot("2026-09-08", "11:00", 60, "Priya", "Gel polish"),
      slot("2026-09-08", "13:00", 60, "Nisha", "Gel Polish "),
      slot("2026-09-08", "15:00", 90, "Aisha", "Extensions"),
      slot("2026-09-10", "11:00", 60, "priya", "Removal"),
    ], week, "2026-09-13");
    assert.deepEqual(s.busiestDay, { date: "2026-09-08", bookings: 3 });
    assert.deepEqual(s.topService, { name: "Gel polish", count: 2 });
    assert.equal(s.clients, 3, "Priya counted once regardless of casing");
    assert.equal(s.returningClients, 1);
    assert.equal(summarize([slot("2026-09-08", "11:00", 60)], week, "2026-09-13").topService, null);
  });

  it("has no busiest day unless one day clearly beats the rest", () => {
    const week = periodOf("week", "2026-09-13");
    const s = summarize([slot("2026-09-13", "11:30", 60), slot("2026-09-13", "11:00", 30)], week, "2026-09-13");
    assert.equal(s.busiestDay, null, "only one day");
    assert.equal(s.busiestHours, "11 AM–12 PM");
    assert.equal(summarize([slot("2026-09-08", "11:00", 60), slot("2026-09-09", "11:00", 60)], week, "2026-09-13").busiestDay, null, "a tie");
  });

});
