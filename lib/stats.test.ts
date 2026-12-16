import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Appointment } from "./appointments.ts";
import { periodOf } from "./periods.ts";
import { periodStats } from "./stats.ts";
import { parseTime } from "./scheduling.ts";

let next = 0;

function booking(over: Partial<Appointment> = {}): Appointment {
  next += 1;
  return {
    id: `a${next}`,
    clientName: "Priya",
    date: "2026-09-10",
    start: parseTime("11:00"),
    durationMinutes: 60,
    serviceName: null,
    phone: null,
    amountInr: null,
    createdAt: "2026-09-01T06:00:00Z",
    createdBy: null,
    createdByHandle: null,
    servedBy: null,
    servedByHandle: null,
    cancelledAt: null,
    ...over,
  };
}

const SEPTEMBER = "2026-09-01";
/** After the month has ended, so a test only opts in to the "not paid yet" rule. */
const AFTERWARDS = "2026-10-05";
function monthStats(list: Appointment[], month: string, today: string) {
  return periodStats(list, periodOf("month", month), today);
}

describe("earnings", () => {
  it("adds up the month and compares it with the one before", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-02", amountInr: 1500 }),
        booking({ date: "2026-09-20", amountInr: 800 }),
        booking({ date: "2026-08-15", amountInr: 1000 }),
        booking({ date: "2026-07-15", amountInr: 9999 }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.equal(s.earnings, 2300);
    assert.equal(s.bookings, 2);
    assert.deepEqual(s.previous, { earnings: 1000, bookings: 1 });
  });

  it("does not count a cancelled booking as money, but keeps it on the record", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-02", amountInr: 1500 }),
        booking({ date: "2026-09-03", amountInr: 2000, cancelledAt: "2026-09-02T10:00:00Z" }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.equal(s.earnings, 1500);
    assert.equal(s.bookings, 1);
    assert.equal(s.cancelled, 1);
  });

  it("averages only the bookings that had a cost written down", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-02", amountInr: 1000 }),
        booking({ date: "2026-09-03", amountInr: 2000 }),
        booking({ date: "2026-09-04" }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.equal(s.averageInr, 1500);
    assert.equal(monthStats([booking({ date: "2026-09-04" })], SEPTEMBER, AFTERWARDS).averageInr, null);
  });
});

describe("day by day", () => {
  it("lists only days with bookings, most recent first", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-02", amountInr: 500 }),
        booking({ date: "2026-09-20", amountInr: 800, start: parseTime("13:00") }),
        booking({ date: "2026-09-20", amountInr: 200, start: parseTime("15:00") }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.deepEqual(s.days, [
      { date: "2026-09-20", bookings: 2, earnings: 1000 },
      { date: "2026-09-02", bookings: 1, earnings: 500 },
    ]);
    assert.equal(s.bestDay?.date, "2026-09-20");
  });

  it("has no best day when nothing was earned", () => {
    const s = monthStats([booking({ date: "2026-09-02" })], SEPTEMBER, AFTERWARDS);
    assert.equal(s.bestDay, null);
    assert.equal(s.days.length, 1);
  });
});

describe("two clients at once", () => {
  it("counts pairs of bookings that share minutes", () => {
    const s = monthStats(
      [
        // Same day, overlapping.
        booking({ date: "2026-09-10", start: parseTime("11:00"), durationMinutes: 60 }),
        booking({ date: "2026-09-10", start: parseTime("11:30"), durationMinutes: 30 }),
        // Same day, back to back — not at once.
        booking({ date: "2026-09-10", start: parseTime("14:00"), durationMinutes: 60 }),
        booking({ date: "2026-09-10", start: parseTime("15:00"), durationMinutes: 60 }),
        // Another day, overlapping.
        booking({ date: "2026-09-12", start: parseTime("12:00"), durationMinutes: 90 }),
        booking({ date: "2026-09-12", start: parseTime("13:00"), durationMinutes: 60 }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.equal(s.doubleBookings, 2);
  });

  it("ignores the same time on a different day, and cancelled bookings", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-10", start: parseTime("11:00") }),
        booking({ date: "2026-09-11", start: parseTime("11:00") }),
        booking({ date: "2026-09-10", start: parseTime("11:00"), cancelledAt: "2026-09-09T10:00:00Z" }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.equal(s.doubleBookings, 0);
  });
});

describe("regulars", () => {
  it("names clients who came more than once, most visits first", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-02", clientName: "priya  sharma", amountInr: 500 }),
        booking({ date: "2026-09-12", clientName: "Priya Sharma", amountInr: 700 }),
        booking({ date: "2026-09-20", clientName: "Priya Sharma", amountInr: 300 }),
        booking({ date: "2026-09-05", clientName: "Nisha", amountInr: 100 }),
        booking({ date: "2026-09-15", clientName: "Nisha", amountInr: 100 }),
        booking({ date: "2026-09-18", clientName: "Kavya" }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.deepEqual(s.regulars, [
      { name: "Priya Sharma", visits: 3, earnings: 1500, lastVisit: "2026-09-20" },
      { name: "Nisha", visits: 2, earnings: 200, lastVisit: "2026-09-15" },
    ]);
    assert.equal(s.clients, 3);
  });
});

describe("who did the work", () => {
  it("groups by the person recorded, and counts the bookings with nobody on them", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-02", servedBy: "u1", servedByHandle: "asha", amountInr: 1000 }),
        booking({ date: "2026-09-03", servedBy: "u1", servedByHandle: "asha", amountInr: 500 }),
        booking({ date: "2026-09-04", servedBy: "u2", servedByHandle: "meera", amountInr: 2000 }),
        booking({ date: "2026-09-05" }),
      ],
      SEPTEMBER,
      AFTERWARDS,
    );
    assert.deepEqual(s.people, [
      { id: "u1", handle: "asha", bookings: 2, earnings: 1500 },
      { id: "u2", handle: "meera", bookings: 1, earnings: 2000 },
    ]);
    assert.equal(s.withoutPerson, 1);
  });
});

describe("what has not happened yet", () => {
  const TODAY = "2026-09-20";

  it("leaves bookings later than today out of the money and keeps them aside", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-18", amountInr: 1000 }),
        booking({ date: "2026-09-20", amountInr: 500 }),
        booking({ date: "2026-09-25", amountInr: 3000 }),
        booking({ date: "2026-09-28", amountInr: 200 }),
      ],
      SEPTEMBER,
      TODAY,
    );
    assert.equal(s.earnings, 1500, "today counts, later days do not");
    assert.equal(s.bookings, 2);
    assert.equal(s.ahead, 2);
    assert.equal(s.through, TODAY);
    assert.equal(s.partial, true);
  });

  it("keeps a later booking out of every other figure too", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-18", clientName: "Priya" }),
        booking({ date: "2026-09-25", clientName: "Priya" }),
        booking({ date: "2026-09-25", clientName: "Kavya", servedBy: "u1", servedByHandle: "meera" }),
        booking({ date: "2026-09-25", start: parseTime("11:30"), durationMinutes: 30, clientName: "Neha" }),
        booking({ date: "2026-09-26", cancelledAt: "2026-09-19T10:00:00Z" }),
      ],
      SEPTEMBER,
      TODAY,
    );
    assert.deepEqual(s.regulars, [], "a visit still to come is not a second visit");
    assert.equal(s.clients, 1);
    assert.equal(s.people.length, 0);
    assert.equal(s.doubleBookings, 0);
    assert.equal(s.days.length, 1);
    assert.equal(s.cancelled, 0, "a booking called off for a later day is not this month's record yet");
  });

  it("counts the whole month once it has ended", () => {
    const list = [
      booking({ date: "2026-09-18", amountInr: 1000 }),
      booking({ date: "2026-09-25", amountInr: 3000 }),
    ];
    const s = monthStats(list, SEPTEMBER, "2026-10-01");
    assert.equal(s.earnings, 4000);
    assert.equal(s.ahead, 0);
    assert.equal(s.partial, false);
    assert.equal(s.through, "2026-09-30");
  });

  it("stops last month at the same point, so the comparison is like for like", () => {
    const s = monthStats(
      [
        booking({ date: "2026-09-18", amountInr: 1000 }),
        booking({ date: "2026-08-15", amountInr: 700 }),
        booking({ date: "2026-08-28", amountInr: 300 }),
      ],
      SEPTEMBER,
      TODAY,
    );
    assert.deepEqual(s.previous, { earnings: 700, bookings: 1 }, "1–20 August against 1–20 September");
  });

});

describe("comparing with the period before", () => {
  it("compares with last month whenever it had bookings and money", () => {
    const list = [
      booking({ date: "2026-10-03", amountInr: 1000 }),
      booking({ date: "2026-09-10", amountInr: 500 }),
      booking({ date: "2026-09-28", amountInr: 900 }),
    ];
    assert.deepEqual(monthStats(list, "2026-10-01", "2026-10-25").previous, { earnings: 500, bookings: 1 });
  });

  it("has nothing to compare with when the period before was empty", () => {
    const s = monthStats([booking({ date: "2026-09-10", amountInr: 1000 })], SEPTEMBER, AFTERWARDS);
    assert.deepEqual(s.previous, { earnings: null, bookings: null }, "nothing in August");
  });

  it("compares bookings but not money when last month had no costs written down", () => {
    const s = monthStats([booking({ date: "2026-09-10", amountInr: 1000 }), booking({ date: "2026-08-10" })], SEPTEMBER, AFTERWARDS);
    assert.deepEqual(s.previous, { earnings: null, bookings: 1 });
  });

  it("compares weeks against the same days of the week before", () => {
    const week = periodOf("week", "2026-10-21");
    const list = [
      booking({ date: "2026-10-19", amountInr: 1000 }),
      booking({ date: "2026-10-21", amountInr: 500 }),
      booking({ date: "2026-10-12", amountInr: 800 }),
      booking({ date: "2026-10-16", amountInr: 900 }),
    ];
    const s = periodStats(list, week, "2026-10-21");
    assert.equal(s.earnings, 1500);
    assert.deepEqual(s.previous, { earnings: 800, bookings: 1 }, "Mon–Wed against last Mon–Wed");
    assert.equal(s.partial, true);
  });

  it("only names a best day when one day clearly beats the rest", () => {
    assert.equal(monthStats([booking({ date: "2026-09-02", amountInr: 500 })], SEPTEMBER, AFTERWARDS).bestDay, null);
    assert.equal(
      monthStats(
        [booking({ date: "2026-09-02", amountInr: 500 }), booking({ date: "2026-09-03", amountInr: 500 })],
        SEPTEMBER,
        AFTERWARDS,
      ).bestDay,
      null,
    );
  });
});
