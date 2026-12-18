import assert from "node:assert/strict";
import { test } from "node:test";

import { moonAltitude, moonCrossing, moonTimes } from "../src/lib/moon.ts";

// Greenwich, around the full moon of 24 Dec 2026: a full moon is opposite the
// sun, so it rises near sunset and sets near sunrise.
const LAT = 51.48;
const LON = 0;

test("a full moon rises in the afternoon and sets in the morning", () => {
  const t = moonTimes(new Date(2026, 11, 24), LAT, LON);
  assert.ok(t.rise && t.set);
  const riseUtc = t.rise!.getUTCHours() + t.rise!.getUTCMinutes() / 60;
  const setUtc = t.set!.getUTCHours() + t.set!.getUTCMinutes() / 60;
  assert.ok(riseUtc > 14 && riseUtc < 18, `rise ${riseUtc}`);
  assert.ok(setUtc > 6 && setUtc < 10, `set ${setUtc}`);
});

test("moonrise comes later each day, by roughly 25 to 80 minutes", () => {
  // Compare instants found near the same UTC afternoon on consecutive days.
  const rise = (day: number) => {
    const start = Date.UTC(2026, 11, day, 10);
    for (let m = 0; m < 24 * 60; m += 2) {
      const a = moonAltitude(start + m * 60000, LAT, LON);
      const b = moonAltitude(start + (m + 2) * 60000, LAT, LON);
      if (a <= 0 && b > 0) return start + m * 60000;
    }
    return NaN;
  };
  const gap = (rise(23) - rise(22)) / 60000 - 24 * 60;
  assert.ok(gap > 25 && gap < 80, `gap ${gap}`);
});

test("crossing runs 0 to 1 while the moon is up and is null when it is down", () => {
  const midnight = Date.UTC(2026, 11, 25, 0); // full moon, high at midnight
  const p = moonCrossing(midnight, LAT, LON);
  assert.ok(p !== null && p > 0.3 && p < 0.7, `p ${p}`);
  assert.equal(moonCrossing(Date.UTC(2026, 11, 24, 12), LAT, LON), null); // midday: down
});
