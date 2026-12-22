import assert from "node:assert/strict";
import test from "node:test";

import { lunarDay, sideAfterSunrise, sunriseSide } from "../src/lib/swaraCalendar.ts";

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
