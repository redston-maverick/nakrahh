import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  OPEN, DAY_END, CLOSE, OVERTIME_CLOSE, DURATIONS,
  earliestStart, excludingId, formatDuration, formatTime, freeIntervals,
  isDayFullyBooked, isEveningFullyBooked, isFullyBooked, isOvertime, isValidStart,
  overlaps, overtimeStartTimes, parseTime, peakOverlap, periodAvailability, sharedBlocks, sharedStartTimes,
  sharedWith, timeline, toTimeString, validStartTimes,
} from "./scheduling.ts";

const t = (text: string) => parseTime(text);
const slot = (id: string, start: string, duration: number) => ({ id, start: t(start), end: t(start) + duration });

describe("time text", () => {
  it("round-trips HH:MM", () => {
    assert.equal(toTimeString(t("11:45")), "11:45");
    assert.equal(parseTime("19:30:00"), 19 * 60 + 30);
  });
  it("formats 12-hour times and durations", () => {
    assert.equal(formatTime(OPEN), "11:00 AM");
    assert.equal(formatTime(t("12:15")), "12:15 PM");
    assert.equal(formatTime(CLOSE), "8:00 PM");
    assert.equal(formatDuration(30), "30 min");
    assert.equal(formatDuration(60), "1 hr");
    assert.equal(formatDuration(90), "1.5 hr");
    assert.equal(formatDuration(150), "2.5 hr");
    assert.equal(formatDuration(195), "3 hr 15 min");
    assert.equal(formatDuration(120), "2 hr");
  });
});

describe("overlap", () => {
  it("detects overlapping and touching intervals correctly", () => {
    const a = { start: t("11:45"), end: t("12:45") };
    assert.equal(overlaps(a, { start: t("11:00"), end: t("12:00") }), true);
    assert.equal(overlaps(a, { start: t("12:30"), end: t("13:00") }), true);
    assert.equal(overlaps(a, { start: t("11:00"), end: t("11:45") }), false, "ending exactly at start is fine");
    assert.equal(overlaps(a, { start: t("12:45"), end: t("13:15") }), false, "starting exactly at end is fine");
  });
});

describe("valid start times", () => {
  it("suggests the next uninterrupted slot, not 11:00, when 11:45–12:45 is taken", () => {
    const booked = [slot("a", "11:45", 60)];
    assert.equal(isValidStart(booked, t("11:00"), 60), false);
    assert.equal(isValidStart(booked, t("11:00"), 30), true);
    assert.equal(earliestStart(booked, 60), t("12:45"));
    assert.equal(earliestStart(booked, 30), t("11:00"));
  });

  it("only offers quarter-hour starts inside opening hours", () => {
    const starts = validStartTimes([], 30);
    assert.equal(starts[0], OPEN);
    assert.equal(starts.at(-1), CLOSE - 30);
    assert.ok(starts.every((s) => s % 15 === 0));
    assert.equal(starts.length, 35);
    assert.equal(isValidStart([], t("11:10"), 30), false);
    assert.equal(isValidStart([], t("10:45"), 30), false);
  });

  it("never lets an appointment run past closing", () => {
    for (const duration of DURATIONS) {
      const last = validStartTimes([], duration).at(-1);
      assert.equal(last, CLOSE - duration);
      assert.equal(isValidStart([], CLOSE - duration + 15, duration), false);
    }
  });

  it("recomputes when the duration changes", () => {
    const booked = [slot("a", "12:00", 60), slot("b", "14:00", 60)];
    assert.equal(earliestStart(booked, 60), t("11:00"));
    assert.equal(earliestStart(booked, 90), t("15:00"), "90 min does not fit 11:00–12:00 or 13:00–14:00");
    assert.equal(earliestStart(booked, 120), t("15:00"));
  });

  it("excludes the appointment being edited from its own conflict check", () => {
    const booked = [slot("me", "12:00", 60), slot("other", "14:00", 60)];
    assert.equal(isValidStart(booked, t("12:00"), 60), false);
    assert.equal(isValidStart(excludingId(booked, "me"), t("12:00"), 60), true);
    assert.equal(isValidStart(excludingId(booked, "me"), t("13:30"), 60), false, "still collides with the other");
  });

  it("returns null when nothing fits", () => {
    const booked = [slot("a", "11:00", 120), slot("b", "13:00", 120), slot("c", "15:00", 120), slot("d", "17:00", 120), slot("e", "19:00", 60)];
    assert.equal(earliestStart(booked, 30), null);
    assert.deepEqual(validStartTimes(booked, 30), []);
  });
});

describe("overtime", () => {
  it("offers only starts that run past closing, ending by midnight", () => {
    const starts = overtimeStartTimes([], 60);
    assert.equal(starts[0], t("19:15"), "19:15–20:15 is the first booking that spills past 8 PM");
    assert.equal(starts.at(-1), OVERTIME_CLOSE - 60);
    assert.ok(starts.every((s) => s + 60 > CLOSE));
    assert.equal(isValidStart([], t("19:30"), 60), false, "not valid in regular hours");
    assert.equal(isValidStart([], t("19:30"), 60, { overtime: true }), true);
    assert.equal(isValidStart([], t("23:30"), 60, { overtime: true }), false, "must end by midnight");
  });

  it("respects other bookings and leaves the regular formulas alone", () => {
    const booked = [slot("a", "19:00", 60)];
    assert.equal(overtimeStartTimes(booked, 60)[0], t("20:00"));
    const late = slot("late", "20:00", 60);
    assert.equal(isOvertime(late), true);
    assert.equal(isOvertime(slot("a", "19:00", 60)), false);
    assert.equal(periodAvailability([late], "evening").bookedMinutes, 0, "overtime never counts as evening time");
    assert.equal(isEveningFullyBooked([late]), false);
    assert.deepEqual(validStartTimes([late], 60).at(-1), t("19:00"), "regular hours still end at 8 PM");
    assert.equal(isValidStart([late], t("19:30"), 60, { overtime: true }), false, "cannot overlap the overtime booking");
  });
});

describe("free intervals and timeline", () => {
  it("lists the gaps between bookings", () => {
    const booked = [slot("a", "11:45", 60), slot("b", "16:00", 120)];
    assert.deepEqual(freeIntervals(booked), [
      { start: t("11:00"), end: t("11:45") },
      { start: t("12:45"), end: t("16:00") },
      { start: t("18:00"), end: t("20:00") },
    ]);
    const entries = timeline(booked);
    assert.deepEqual(entries.map((e) => e.kind), ["free", "booked", "free", "booked", "free"]);
    assert.equal(entries[0].kind === "free" && entries[0].bookable, true);
  });

  it("shows an overtime booking after the last regular gap", () => {
    const entries = timeline([slot("late", "20:00", 60), slot("a", "18:00", 60)]);
    assert.deepEqual(entries.map((e) => e.kind), ["free", "booked", "free", "booked"]);
    assert.deepEqual(entries[2], { kind: "free", start: t("19:00"), end: t("20:00"), bookable: true });
  });

  it("marks gaps shorter than 30 minutes as not bookable", () => {
    const booked = [slot("a", "11:15", 30)];
    const [gap] = timeline(booked);
    assert.equal(gap.kind, "free");
    assert.equal(gap.kind === "free" && gap.bookable, false);
  });
});

describe("period availability", () => {
  it("is fully booked when no 30-minute slot fits, even if minutes remain", () => {
    // 15 free minutes at 15:45 and evening starts booked at 16:00: day is full.
    const booked = [slot("a", "11:00", 120), slot("b", "13:00", 120), slot("c", "15:00", 30), slot("d", "16:00", 120)];
    const day = periodAvailability(booked, "day");
    assert.equal(day.freeMinutes, 30, "15:30–16:00 minutes remain");
    assert.equal(day.hasSlot, true, "15:30 works for 30 min");
    const tighter = [...booked.filter((s) => s.id !== "c"), slot("c", "15:00", 45 as number)];
    assert.equal(isDayFullyBooked(tighter), true, "15:45–16:00 is too short");
    assert.equal(isEveningFullyBooked(tighter), false);
    assert.equal(isFullyBooked(tighter), false);
  });

  it("counts a 15:45 start as Day availability when the slot spills past 4 PM", () => {
    const booked = [slot("a", "11:00", 120), slot("b", "13:00", 120), slot("c", "15:00", 45 as number), slot("d", "16:15", 120)];
    assert.equal(isDayFullyBooked(booked), false, "a 30-min booking at 15:45 fits");
    assert.equal(periodAvailability(booked, "day").bookedMinutes, 5 * 60 - 15);
  });

  it("reports the evening and the whole day as full", () => {
    const evening = [slot("d", "16:00", 120), slot("e", "18:00", 120)];
    assert.equal(isEveningFullyBooked(evening), true);
    assert.equal(isDayFullyBooked(evening), false);
    const all = [...evening, slot("a", "11:00", 120), slot("b", "13:00", 120), slot("c", "15:00", 60)];
    assert.equal(isFullyBooked(all), true);
    assert.equal(periodAvailability(all, "day").freeMinutes, 0);
    assert.equal(periodAvailability(all, "evening").bookedMinutes, 4 * 60);
  });

  it("empty day has both periods open", () => {
    assert.equal(isDayFullyBooked([]), false);
    assert.equal(isEveningFullyBooked([]), false);
    assert.equal(periodAvailability([], "day").freeMinutes, DAY_END - OPEN);
    assert.equal(periodAvailability([], "evening").freeMinutes, CLOSE - DAY_END);
  });
});

describe("money", () => {
  it("formats and parses whole rupees", async () => {
    const { formatInr, parseInr } = await import("./appointments.ts");
    assert.equal(formatInr(800), "₹800");
    assert.equal(formatInr(1500), "₹1,500");
    assert.equal(formatInr(125000), "₹1,25,000");
    assert.equal(parseInr("800"), 800);
    assert.equal(parseInr(" 1,500 "), 1500);
    assert.equal(parseInr(""), null);
    assert.equal(parseInr("abc"), null);
    assert.equal(parseInr("99999999"), null, "over the cap");
  });
});

describe("two clients at once", () => {
  it("counts the busiest minute of a stretch, not the number of bookings touching it", () => {
    const booked = [slot("a", "11:00", 60), slot("b", "12:00", 60)];
    assert.equal(peakOverlap(booked, { start: t("11:00"), end: t("13:00") }), 1, "back to back is never two at once");
    assert.equal(peakOverlap([...booked, slot("c", "11:30", 60)], { start: t("11:00"), end: t("13:00") }), 2);
    assert.equal(peakOverlap(booked, { start: t("13:00"), end: t("14:00") }), 0);
  });

  it("keeps a busy time out of the normal list but allows it when asked for", () => {
    const booked = [slot("a", "12:00", 60)];
    assert.equal(isValidStart(booked, t("12:00"), 60), false);
    assert.equal(isValidStart(booked, t("12:00"), 60, { alongside: true }), true);
  });

  it("refuses a third client in the same time however it is asked for", () => {
    const booked = [slot("a", "12:00", 60), slot("b", "12:00", 60)];
    assert.equal(isValidStart(booked, t("12:00"), 60, { alongside: true }), false);
    assert.equal(isValidStart(booked, t("12:30"), 30, { alongside: true }), false);
    assert.equal(isValidStart(booked, t("13:00"), 60, { alongside: true }), true, "after both end is free again");
  });

  it("lists shared starts separately from free ones, never both", () => {
    const booked = [slot("a", "12:00", 60)];
    const free = validStartTimes(booked, 60);
    const shared = sharedStartTimes(booked, 60);
    assert.ok(!free.includes(t("12:00")));
    assert.ok(shared.includes(t("12:00")));
    assert.ok(shared.every((start) => !free.includes(start)));
    assert.deepEqual(sharedStartTimes([], 60), [], "an empty day shares nothing");
  });

  it("offers no shared start where two clients are already booked", () => {
    const booked = [slot("a", "12:00", 60), slot("b", "12:00", 60)];
    assert.ok(!sharedStartTimes(booked, 60).includes(t("12:00")));
  });

  it("names the other bookings covering the same minutes", () => {
    const a = slot("a", "12:00", 60);
    const b = slot("b", "12:00", 60);
    const c = slot("c", "13:00", 60);
    assert.deepEqual(sharedWith([a, b, c], a).map((s) => s.id), ["b"]);
    assert.deepEqual(sharedWith([a, b, c], c).map((s) => s.id), [], "touching ends do not share");
  });

  it("leaves free time and day status counting one client at a time", () => {
    const alone = [slot("a", "12:00", 60)];
    const shared = [...alone, slot("b", "12:00", 60)];
    assert.equal(
      periodAvailability(alone, "day").freeMinutes,
      periodAvailability(shared, "day").freeMinutes,
      "a second client in the same hour does not change how much of the day is free",
    );
    assert.equal(isFullyBooked(alone), isFullyBooked(shared));
  });
});

describe("shared blocks", () => {
  it("folds a busy stretch into one choice at the booked client's own time", () => {
    const booked = [slot("priya", "12:00", 60)];
    const starts = sharedStartTimes(booked, 60);
    assert.ok(starts.length > 5, "the raw list is long");
    const blocks = sharedBlocks(booked, starts, 60);
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].start, t("12:00"));
    assert.deepEqual(blocks[0].with.map((s) => s.id), ["priya"]);
    assert.equal(blocks[0].others.length, starts.length - 1);
    assert.ok(!blocks[0].others.includes(t("12:00")));
  });
  it("gives each client their own block, and a separate one where both overlap", () => {
    const booked = [slot("a", "11:00", 60), slot("b", "13:00", 60)];
    const blocks = sharedBlocks(booked, sharedStartTimes(booked, 120), 120);
    assert.deepEqual(blocks.map((b) => b.with.map((s) => s.id).join("+")), ["a", "a+b", "b"]);
    assert.equal(blocks[0].start, t("11:00"));
    assert.equal(blocks[2].start, t("13:00"));
  });
  it("is empty when nothing is shared", () => {
    assert.deepEqual(sharedBlocks([], [], 30), []);
  });
});
