import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  type Appointment,
  doneBy,
  isEditable,
  isOpenByAdmin,
  personLabel,
  sharingLabel,
  toSlot,
} from "./appointments.ts";
import { parseTime } from "./scheduling.ts";

const TODAY = "2026-09-19";

const booking = (over: Partial<Appointment> = {}): Appointment => ({
  id: "a",
  clientName: "Priya",
  date: TODAY,
  start: parseTime("12:00"),
  durationMinutes: 60,
  serviceName: null,
  phone: null,
  amountInr: null,
  createdAt: "2026-09-19T06:00:00Z",
  createdBy: null,
  createdByHandle: null,
  servedBy: null,
  servedByHandle: null,
  cancelledAt: null,
  ...over,
});

describe("who may change a booking", () => {
  it("stays open to everyone until the end of the day after it happened", () => {
    assert.equal(isEditable(booking(), TODAY), true);
    assert.equal(isEditable(booking({ date: "2026-09-18" }), TODAY), true);
    assert.equal(isEditable(booking({ date: "2026-09-17" }), TODAY), false);
    assert.equal(isEditable(booking({ date: "2026-10-01" }), TODAY), true);
  });

  it("opens a booking of any age to an admin", () => {
    const old = booking({ date: "2025-01-04" });
    assert.equal(isEditable(old, TODAY), false);
    assert.equal(isEditable(old, TODAY, true), true);
  });

  it("keeps a cancelled booking closed, admin or not", () => {
    const off = booking({ cancelledAt: "2026-09-19T07:00:00Z" });
    assert.equal(isEditable(off, TODAY), false);
    assert.equal(isEditable(off, TODAY, true), false);
  });

  it("explains itself only when being an admin is the reason", () => {
    assert.equal(isOpenByAdmin(booking(), TODAY, true), false, "today needs no explaining");
    assert.equal(isOpenByAdmin(booking({ date: "2025-01-04" }), TODAY, true), true);
    assert.equal(isOpenByAdmin(booking({ date: "2025-01-04" }), TODAY, false), false);
  });
});

describe("naming who shares a time", () => {
  const a = toSlot(booking({ id: "a", clientName: "Priya" }));
  const b = toSlot(booking({ id: "b", clientName: "Anu" }));
  const later = toSlot(booking({ id: "c", clientName: "Meera", start: parseTime("13:00") }));

  it("names the other client, and says nothing when there is none", () => {
    assert.equal(sharingLabel([a, b], a), "with Anu");
    assert.equal(sharingLabel([a, b, later], later), null);
    assert.equal(sharingLabel([a], a), null);
  });

  it("counts the rest rather than listing them", () => {
    const c = toSlot(booking({ id: "c", clientName: "Meera", start: parseTime("12:30") }));
    assert.equal(sharingLabel([a, b, c], a), "with Anu +1");
  });
});

describe("done by", () => {
  it("shows a sign-in handle with an @ and a plain name as it is", () => {
    assert.equal(personLabel("asha"), "@asha");
    assert.equal(personLabel("meera.k"), "@meera.k");
    assert.equal(personLabel("Nail staff 2"), "Nail staff 2");
  });
  it("names the technician, or nobody", () => {
    assert.equal(doneBy(booking({ servedBy: "u1", servedByHandle: "Asha" })), "Asha");
    assert.equal(doneBy(booking({ servedBy: "u2", servedByHandle: "kavya" })), "@kavya");
    assert.equal(doneBy(booking()), null);
  });
});
