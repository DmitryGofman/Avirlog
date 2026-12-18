import assert from "node:assert/strict";
import { test } from "node:test";

import { sunTimes } from "../src/lib/sun.ts";

const minUTC = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

test("equinox at the equator, lon 0: about 06:00 / 18:00 UTC", () => {
  const s = sunTimes(new Date(2024, 2, 20), 0, 0);
  assert.ok(s.sunrise && s.sunset);
  assert.ok(Math.abs(minUTC(s.sunrise) - 360) <= 12, `sunrise ${minUTC(s.sunrise)}`);
  assert.ok(Math.abs(minUTC(s.sunset) - 1080) <= 12, `sunset ${minUTC(s.sunset)}`);
  assert.ok(Math.abs(s.dayLengthMin - 720) <= 12);
});

test("longitude shifts solar time 4 minutes per degree", () => {
  const a = sunTimes(new Date(2024, 2, 20), 0, 0);
  const b = sunTimes(new Date(2024, 2, 20), 0, 90);
  const diff = minUTC(a.solarNoon) - minUTC(b.solarNoon);
  assert.ok(Math.abs(diff - 360) <= 1, `diff ${diff}`);
});

test("London summer solstice day is about 16.5 h", () => {
  const s = sunTimes(new Date(2024, 5, 21), 51.5, -0.12);
  assert.ok(s.dayLengthMin > 960 && s.dayLengthMin < 1020, `len ${s.dayLengthMin}`);
});

test("polar night and midnight sun", () => {
  assert.equal(sunTimes(new Date(2024, 11, 21), 80, 0).polar, "night");
  assert.equal(sunTimes(new Date(2024, 5, 21), 80, 0).polar, "day");
});
