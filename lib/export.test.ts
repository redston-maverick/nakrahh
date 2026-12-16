import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Appointment } from "./appointments.ts";
import { EXPORT_COLUMNS, exportFileName, toExportRow, toExportSheet } from "./export.ts";
import { buildXlsx, columnLetter } from "./xlsx.ts";

function booking(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: "a1",
    clientName: "Priya Sharma",
    date: "2026-09-14",
    start: 11 * 60 + 45,
    durationMinutes: 60,
    serviceName: "Gel manicure",
    phone: "98765 43210",
    amountInr: 1500,
    createdAt: "2026-09-13T10:00:00Z",
    createdBy: "u1",
    createdByHandle: "asha",
    servedBy: "u2",
    servedByHandle: "meera",
    cancelledAt: null,
    ...overrides,
  };
}

describe("export rows", () => {
  it("writes one row per booking in the column order", () => {
    assert.deepEqual(toExportRow(booking()), [
      "2026-09-14",
      "Mon",
      "11:45 AM",
      "12:45 PM",
      "1 hr",
      "Priya Sharma",
      "98765 43210",
      "Gel manicure",
      1500,
      "Booked",
      "@meera",
      "@asha",
    ]);
  });
  it("keeps the amount a number so Excel can add it up", () => {
    assert.equal(typeof toExportRow(booking())[8], "number");
  });
  it("leaves blanks empty and marks cancelled bookings", () => {
    const row = toExportRow(
      booking({
        phone: null,
        serviceName: null,
        amountInr: null,
        servedBy: null,
        servedByHandle: null,
        createdByHandle: null,
        cancelledAt: "2026-09-13T12:00:00Z",
      }),
    );
    assert.equal(row[6], null);
    assert.equal(row[7], null);
    assert.equal(row[8], null);
    assert.equal(row[9], "Cancelled");
    assert.equal(row[10], null);
    assert.equal(row[11], null);
  });
  it("names the file and the sheet after the range", () => {
    assert.equal(
      exportFileName("2026-09-01", "2026-09-30"),
      "Nakrahh bookings 2026-09-01 to 2026-09-30.xlsx",
    );
    assert.equal(
      exportFileName("2026-09-01", "2026-09-01"),
      "Nakrahh bookings 2026-09-01.xlsx",
    );
    const sheet = toExportSheet([booking()], "2026-09-01", "2026-09-30");
    assert.ok(sheet.name.length <= 31);
    assert.equal(sheet.columns.length, EXPORT_COLUMNS.length);
    assert.equal(sheet.rows.length, 1);
  });
});

describe("xlsx file", () => {
  const bytes = buildXlsx(
    toExportSheet([booking(), booking({ id: "a2", clientName: 'Ann & "Bo" <x>' })], "2026-09-01", "2026-09-30"),
  );

  it("starts with the ZIP signature and ends with the central directory", () => {
    assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
    const end = bytes.length - 22;
    assert.deepEqual([...bytes.slice(end, end + 4)], [0x50, 0x4b, 0x05, 0x06]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    assert.equal(view.getUint16(end + 10, true), 6); // six parts make an .xlsx
  });

  it("holds the sheet, and escapes text that would break the XML", () => {
    const text = Buffer.from(bytes).toString("latin1");
    assert.ok(text.includes("xl/worksheets/sheet1.xml"));
    assert.ok(text.includes("[Content_Types].xml"));
    assert.ok(text.includes("Ann &amp; &quot;Bo&quot; &lt;x&gt;") || text.includes('Ann &amp; "Bo" &lt;x&gt;'));
  });

  it("numbers columns A, B … Z, AA", () => {
    assert.equal(columnLetter(0), "A");
    assert.equal(columnLetter(25), "Z");
    assert.equal(columnLetter(26), "AA");
    assert.equal(columnLetter(27), "AB");
  });
});
