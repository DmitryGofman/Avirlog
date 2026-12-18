// Run with:  yarn test   (plain Node — no Jest, no simulator)
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  chunk,
  describeReport,
  shouldPushConsent,
  signupSettingsPayload,
  toBulkLog,
  uploadableLogs,
} from "../src/lib/migrateLogic.ts";

test("chunk splits into groups of at most the size", () => {
  const items = Array.from({ length: 1203 }, (_, i) => i);
  const parts = chunk(items, 500);
  assert.deepEqual(parts.map((p) => p.length), [500, 500, 203]);
  assert.equal(parts.flat().length, 1203);
  assert.deepEqual(chunk([], 500), []);
  assert.deepEqual(chunk([1, 2, 3], 0), [[1], [2], [3]]);
  assert.deepEqual(chunk(items.slice(0, 500), 500).map((p) => p.length), [500]);
});

test("toBulkLog keeps created_at and omits nulls", () => {
  const out = toBulkLog({
    id: "a",
    nostril_state: "left",
    blend: null,
    mood_score: 4,
    note: null,
    tags: ["calm"],
    local_date: "2026-01-02",
    local_hour: 7,
    tz_offset_minutes: -300,
    created_at: "2026-01-02T12:00:00.000Z",
  });
  assert.deepEqual(out, {
    id: "a",
    nostril_state: "left",
    mood_score: 4,
    tags: ["calm"],
    local_date: "2026-01-02",
    local_hour: 7,
    tz_offset_minutes: -300,
    created_at: "2026-01-02T12:00:00.000Z",
  });
  assert.equal("blend" in out, false);
  assert.deepEqual(toBulkLog({ id: "b", nostril_state: "both", local_date: "2026-01-03" }).tags, []);
});

test("uploadableLogs drops malformed rows", () => {
  const rows = [
    { id: "a", nostril_state: "left", local_date: "2026-01-01" },
    { id: "", nostril_state: "left", local_date: "2026-01-01" },
    { id: "c", nostril_state: "left", local_date: "" },
  ];
  assert.deepEqual(uploadableLogs(rows).map((l) => l.id), ["a"]);
});

test("sign-in only pushes consent that is true here and false on the server", () => {
  assert.equal(shouldPushConsent(true, false), true);
  assert.equal(shouldPushConsent(true, true), false);
  assert.equal(shouldPushConsent(false, true), false);
  assert.equal(shouldPushConsent(false, false), false);
});

test("signup settings payload drops server-stamped consent timestamps", () => {
  const out = signupSettingsPayload({
    research_consent: true,
    research_consent_at: "x",
    research_revoked_at: null,
    theme: "dark",
  });
  assert.deepEqual(out, { research_consent: true, theme: "dark" });
});

test("describeReport words", () => {
  assert.equal(describeReport("done", 132, 132), "Backed up 132 logs");
  assert.equal(describeReport("done", 1, 1), "Backed up 1 log");
  assert.equal(describeReport("done", 0, 0), null);
  assert.equal(describeReport("skipped", 0, 0), null);
  assert.match(describeReport("partial", 500, 800) ?? "", /500 of 800/);
});

import { shareRows } from "../src/lib/researchSummary.ts";

test("shareRows accepts fractions or percentages", () => {
  assert.deepEqual(shareRows({ left: 0.3, right: 0.5, both: 0.2 }), [
    { key: "left", percent: 30 },
    { key: "both", percent: 20 },
    { key: "right", percent: 50 },
  ]);
  assert.deepEqual(shareRows({ left: 30, right: 50, both: 20 }).map((r) => r.percent), [30, 20, 50]);
  assert.deepEqual(shareRows({ left: 0, right: 0, both: 0 }).map((r) => r.percent), [0, 0, 0]);
});
