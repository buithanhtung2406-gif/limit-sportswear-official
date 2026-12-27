import assert from "node:assert/strict";
import test from "node:test";
import { previousPeriod, vietnamToday } from "../lib/dashboard-period.ts";

const month = { start: "2026-12-01", end: "2026-12-31" };

test("an unfinished month is compared with the same days of the previous month", () => {
  assert.deepEqual(previousPeriod("month", month, "2026-12-27"), { start: "2026-11-01", end: "2026-11-27", partial: true });
  assert.deepEqual(previousPeriod("month", { start: "2026-03-01", end: "2026-03-31" }, "2026-03-30"), { start: "2026-02-01", end: "2026-02-28", partial: true });
});

test("a finished month is compared with the whole previous month, across years", () => {
  assert.deepEqual(previousPeriod("month", month, "2027-01-05"), { start: "2026-11-01", end: "2026-11-30", partial: false });
  assert.deepEqual(previousPeriod("month", { start: "2026-01-01", end: "2026-01-31" }, "2026-01-31"), { start: "2025-12-01", end: "2025-12-31", partial: false });
});

test("weeks shift by seven days", () => {
  const week = { start: "2026-12-28", end: "2027-01-03" };
  assert.deepEqual(previousPeriod("week", week, "2026-12-30"), { start: "2026-12-21", end: "2026-12-23", partial: true });
  assert.deepEqual(previousPeriod("week", week, "2027-02-01"), { start: "2026-12-21", end: "2026-12-27", partial: false });
});

test("today follows Vietnam time", () => {
  assert.equal(vietnamToday(Date.parse("2026-12-26T18:30:00Z")), "2026-12-27");
});
