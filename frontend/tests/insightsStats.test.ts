import assert from "node:assert/strict";
import { test } from "node:test";

import {
  dailyTimeline,
  formatDuration,
  hourlyShares,
  radarAxes,
  switchStats,
  timeOnEachSide,
  weekdayIndex,
  weekdayShares,
  type StatLog,
  settle,
  type State,
} from "../src/lib/insightsStats.ts";

const MIN = 60000;
function log(iso: string, s: State, extra: Partial<StatLog> = {}): StatLog {
  return {
    nostril_state: s,
    created_at: iso,
    local_date: iso.slice(0, 10),
    local_hour: Number(iso.slice(11, 13)),
    ...extra,
  };
}

test("switchStats: average, median and count", () => {
  const logs = [
    log("2024-05-01T08:00:00Z", "left"),
    log("2024-05-01T09:00:00Z", "right"), // switch 1
    log("2024-05-01T10:00:00Z", "right"),
    log("2024-05-01T11:00:00Z", "left"), // switch 2, +120 min
    log("2024-05-01T13:00:00Z", "both"), // switch 3, +120 min
  ];
  const s = switchStats(logs.reverse());
  assert.equal(s.switches, 3);
  assert.equal(s.avgMs, 120 * MIN);
  assert.equal(s.medianMs, 120 * MIN);
  assert.equal(s.uncertaintyMs, 60 * MIN);
});

test("switchStats: gaps over 6 h are not counted", () => {
  const s = switchStats([
    log("2024-05-01T08:00:00Z", "left"),
    log("2024-05-01T09:00:00Z", "right"), // switch
    log("2024-05-02T09:00:00Z", "left"), // after gap: ignored
    log("2024-05-02T10:00:00Z", "right"), // switch, but no interval across the gap
  ]);
  assert.equal(s.switches, 2);
  assert.equal(s.avgMs, null);
  assert.equal(s.medianMs, null);
});

test("switchStats: fewer than 2 switches gives null averages", () => {
  assert.equal(switchStats([]).avgMs, null);
  const one = switchStats([log("2024-05-01T08:00:00Z", "left"), log("2024-05-01T09:00:00Z", "right")]);
  assert.equal(one.switches, 1);
  assert.equal(one.avgMs, null);
});

test("formatDuration", () => {
  assert.equal(formatDuration(102 * MIN), "1 h 42 min");
  assert.equal(formatDuration(45 * MIN), "45 min");
  assert.equal(formatDuration(120 * MIN), "2 h");
});

test("hourly and weekday shares", () => {
  const logs = [
    log("2024-05-01T08:00:00Z", "left"), // Wednesday
    log("2024-05-01T08:30:00Z", "right"),
    log("2024-05-06T23:00:00Z", "both"), // Monday
  ];
  const h = hourlyShares(logs);
  assert.equal(h[8].left, 1);
  assert.equal(h[8].right, 1);
  assert.equal(h[23].both, 1);
  assert.equal(weekdayIndex("2024-05-06"), 0);
  const w = weekdayShares(logs);
  assert.equal(w[2].left, 1);
  assert.equal(w[0].both, 1);
});

test("radarAxes shares and score means", () => {
  const r = radarAxes([
    log("2024-05-01T08:00:00Z", "left", { mood_score: 8, energy_score: 6, focus_score: 4 }),
    log("2024-05-01T09:00:00Z", "left", { mood_score: 6 }),
    log("2024-05-01T10:00:00Z", "right"),
    log("2024-05-01T11:00:00Z", "both"),
  ]);
  assert.equal(r.share.left, 0.5);
  assert.ok(r.scores);
  assert.ok(Math.abs(r.scores.left!.mood - 0.7) < 1e-9);
  assert.equal(r.scores.right, null);
  assert.equal(radarAxes([log("2024-05-01T08:00:00Z", "left")]).scores, null);
});

test("dailyTimeline fills missing days", () => {
  const t = dailyTimeline(
    [log("2024-05-03T08:00:00Z", "left"), log("2024-05-03T09:00:00Z", "right")],
    3,
  );
  assert.deepEqual(t.map((d) => d.date), ["2024-05-01", "2024-05-02", "2024-05-03"]);
  assert.equal(t[0].total, 0);
  assert.equal(t[2].share.left, 0.5);
});

test("taps within a minute count once, as the last one", () => {
  const at = (sec: number, nostril_state: State, more = {}) => ({
    nostril_state,
    created_at: new Date(Date.UTC(2026, 0, 5, 9, 0, sec)).toISOString(),
    local_date: "2026-01-05",
    local_hour: 9,
    ...more,
  });
  const logs = [at(0, "left", { mood_score: 7, tags: ["Tea"] }), at(5, "right", { tags: [] }), at(40, "left", { tags: ["Work"] }), at(7200, "right"), at(7205, "left"), at(14400, "right")];
  const s = settle(logs);
  assert.deepEqual(s.logs.map((l) => l.nostril_state), ["left", "left", "right"]);
  assert.equal(s.logs[0].created_at, logs[2].created_at);
  assert.equal((s.logs[0] as { mood_score?: number }).mood_score, 7);
  assert.deepEqual((s.logs[0] as { tags?: string[] }).tags, ["Tea", "Work"]);
  assert.equal(s.skipped.size, 3);
  assert.equal(s.skipped.has(logs[2]), false);
  assert.equal(switchStats(s.logs).switches, 1);
});

test("steady logging is not swallowed: the minute runs from the first tap", () => {
  const logs = [0, 40, 80, 120].map((sec) => ({ created_at: new Date(Date.UTC(2026, 0, 5, 9, 0, sec)).toISOString() }));
  assert.equal(settle(logs).logs.length, 2);
});

test("timeOnEachSide: a log holds until the next, the last until now", () => {
  const at = (h: number, m = 0) => new Date(2024, 4, 1, h, m).toISOString();
  const logs = [log(at(11), "both"), log(at(8), "left"), log(at(10), "right")];
  const today = timeOnEachSide(logs, "2024-05-01", "2024-05-01", new Date(2024, 4, 1, 11, 30).getTime());
  assert.deepEqual(today, { left: 120 * MIN, right: 60 * MIN, both: 30 * MIN });
  // Just logged: that side alone, not an empty bar.
  const now = new Date(2024, 4, 1, 8).getTime();
  assert.deepEqual(timeOnEachSide([log(at(8), "left")], "2024-05-01", "2024-05-01", now), { left: 1, right: 0, both: 0 });
  assert.deepEqual(timeOnEachSide([], "2024-05-01", "2024-05-01", now), { left: 0, right: 0, both: 0 });
});

test("timeOnEachSide: on a day gone by the last log stops at midnight or after six hours", () => {
  const at = (h: number) => new Date(2024, 4, 1, h).toISOString();
  const later = new Date(2024, 4, 9).getTime();
  assert.equal(timeOnEachSide([log(at(9), "left")], "2024-05-01", "2024-05-09", later).left, 6 * 60 * MIN);
  assert.equal(timeOnEachSide([log(at(22), "right")], "2024-05-01", "2024-05-09", later).right, 2 * 60 * MIN);
});
