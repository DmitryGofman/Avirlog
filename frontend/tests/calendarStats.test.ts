import assert from "node:assert/strict";
import { test } from "node:test";

import { byDay, canStep, hoursOf, leanDays, leanStep, monthCell, periodRange, stepPeriod } from "../src/lib/calendarStats.ts";

const log = (date: string, hour: number, state: "left" | "both" | "right", blend?: number) => ({
  nostril_state: state,
  blend,
  local_date: date,
  local_hour: hour,
  created_at: `${date}T${String(hour).padStart(2, "0")}:00:00Z`,
});

test("periods: ranges and steps", () => {
  assert.deepEqual(periodRange("month", "2028-02-10"), { start: "2028-02-01", end: "2028-02-29" });
  assert.deepEqual(periodRange("week", "2026-01-03"), { start: "2025-12-28", end: "2026-01-03" });
  assert.deepEqual(periodRange("year", "2026-05-05"), { start: "2026-01-01", end: "2026-12-31" });
  // 31 March back a month lands on the last of February, not in March.
  assert.equal(stepPeriod("month", "2026-03-31", -1, "2026-12-21"), "2026-02-28");
  assert.equal(stepPeriod("year", "2028-02-29", -1, "2028-02-29"), "2027-02-28");
  assert.equal(stepPeriod("month", "2026-11-30", 1, "2026-12-21"), "2026-12-21");
  assert.equal(stepPeriod("month", "2026-01-15", -1, "2026-12-21"), "2025-12-15");
});

test("periods: stop at today and at the first log", () => {
  assert.equal(canStep("month", "2026-12-21", 1, "2026-12-21", "2026-01-01"), false);
  assert.equal(canStep("month", "2026-12-21", -1, "2026-12-21", "2026-12-03"), false);
  assert.equal(canStep("month", "2026-12-21", -1, "2026-12-21", "2026-11-30"), true);
  assert.equal(canStep("week", "2026-12-21", -1, "2026-12-21", null), false);
});

test("month grid starts on Monday", () => {
  assert.deepEqual(monthCell("2026-12-01"), { col: 1, row: 0 }); // a Tuesday
  assert.deepEqual(monthCell("2026-12-21"), { col: 0, row: 3 });
});

test("days lean by blend where there is one", () => {
  const days = byDay([log("2026-12-01", 8, "right", 60), log("2026-12-01", 9, "left"), log("2026-12-02", 9, "both"), log("2026-12-03", 9, "right")]);
  assert.equal(days.get("2026-12-01")!.mean, 30);
  assert.deepEqual(leanDays(days.values()), { left: 1, even: 1, right: 1 });
  assert.deepEqual([0, 19, 20, 50, 80, 100].map(leanStep), [0, 0, 1, 2, 4, 4]);
});

test("hours carry on to the next log, but not across a long gap", () => {
  const day = byDay([log("2026-12-01", 8, "left"), log("2026-12-01", 11, "right"), log("2026-12-01", 20, "left")]).get("2026-12-01");
  const h = hoursOf(day);
  assert.deepEqual(h.slice(7, 13), [null, 0, 0, 0, 100, null]);
  assert.equal(h[19], null);
  assert.equal(h[20], 0);
  assert.equal(h[21], null);
  assert.ok(hoursOf(undefined).every((x) => x === null));
});
