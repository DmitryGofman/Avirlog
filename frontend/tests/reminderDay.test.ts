import assert from "node:assert/strict";
import { test } from "node:test";

import { asleepAt, asleepSpans, remindersPerDay } from "../src/lib/reminderDay.ts";

const night = { quiet: true, start: 22 * 60, end: 7 * 60, intervalSeconds: 900 };

test("a pause across midnight leaves the day between", () => {
  assert.deepEqual(asleepSpans(night), [[0, 420], [1320, 1440]]);
  assert.equal(asleepAt(0, night), true);
  assert.equal(asleepAt(420, night), false);
  assert.equal(asleepAt(1320, night), true);
  assert.equal(remindersPerDay(night), 60);
});

test("a pause within the day, and none", () => {
  const nap = { ...night, start: 13 * 60, end: 15 * 60, intervalSeconds: 3600 };
  assert.deepEqual(asleepSpans(nap), [[780, 900]]);
  assert.equal(remindersPerDay(nap), 22);
  assert.equal(remindersPerDay({ ...night, quiet: false }), 96);
  // The same hour at both ends pauses nothing, as the reminders themselves do.
  assert.equal(remindersPerDay({ ...night, end: night.start }), 96);
});
