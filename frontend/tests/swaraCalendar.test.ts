import assert from "node:assert/strict";
import test from "node:test";

import { lunarDay, sideAfterSunrise, sunriseSide, timetableMatch } from "../src/lib/swaraCalendar.ts";

const row = (from: number) => Array.from({ length: 15 }, (_, i) => sunriseSide(from + i)[0]).join("");

test("the bright half starts left, the dark half right, in threes", () => {
  assert.equal(row(0), "lllrrrlllrrrlll");
  assert.equal(row(15), "rrrlllrrrlllrrr");
});

test("lunar days run from new moon to new moon", () => {
  assert.equal(lunarDay(0), 0);
  assert.equal(lunarDay(0.5), 15);
  assert.equal(lunarDay(0.9999), 29);
  assert.equal(lunarDay(1), 0);
  assert.equal(lunarDay(-0.01), 29);
});

test("the sides take turns after sunrise", () => {
  assert.equal(sideAfterSunrise(0, 0.5), "left");
  assert.equal(sideAfterSunrise(0, 1.5), "right");
  assert.equal(sideAfterSunrise(15, 0), "right");
});

test("the timetable is scored on left and right only, from the last sunrise", () => {
  const at = (h: number, m = 30) => new Date(2026, 5, 10, h, m).toISOString();
  const six = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6);
  const logs = [
    { nostril_state: "left", created_at: at(6) }, // first hour: left
    { nostril_state: "left", created_at: at(7) }, // second: right
    { nostril_state: "both", created_at: at(8) },
    { nostril_state: "right", created_at: at(5) }, // 23.5 h after yesterday's: right
  ];
  assert.deepEqual(timetableMatch(logs, six, () => 0), { hits: 2, total: 3 });
  assert.deepEqual(timetableMatch(logs, () => null, () => 0), { hits: 0, total: 0 });
});
