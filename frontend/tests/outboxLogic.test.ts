// Run with:  yarn test   (plain Node — no Jest, no simulator)
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  appendEntry,
  buildOutboxEntry,
  isRetryableStatus,
  mergeDates,
  mergeLogs,
  parseRange,
  removeConfirmed,
} from "../src/lib/outboxLogic.ts";

const entry = (id: string, date: string, state = "left", created = "2026-01-01T10:00:00.000Z") =>
  buildOutboxEntry({ id, nostril_state: state, local_date: date }, "u1", created, () => "gen", 9);

test("only network failures and 5xx are retryable", () => {
  assert.equal(isRetryableStatus(0), true);
  assert.equal(isRetryableStatus(500), true);
  assert.equal(isRetryableStatus(503), true);
  for (const s of [400, 401, 404, 422, 429]) assert.equal(isRetryableStatus(s), false);
  assert.equal(isRetryableStatus(undefined), false);
});

test("buildOutboxEntry keeps the client id, else generates one, and stamps created_at", () => {
  const a = buildOutboxEntry({ id: "abc", nostril_state: "both", local_date: "2026-01-02", tags: ["x"] }, "u1", "T", () => "gen", 7);
  assert.equal(a.id, "abc");
  assert.equal(a.created_at, "T");
  assert.equal(a.user_id, "u1");
  assert.equal(a.local_hour, 7);
  assert.deepEqual(a.tags, ["x"]);
  assert.equal(buildOutboxEntry({ nostril_state: "left", local_date: "d" }, "u1", "T", () => "gen", 7).id, "gen");
});

test("append is idempotent by id; removeConfirmed drops only confirmed ids", () => {
  const a = entry("a", "2026-01-01");
  const b = entry("b", "2026-01-01");
  const box = appendEntry(appendEntry([], a), a);
  assert.equal(box.length, 1);
  assert.deepEqual(removeConfirmed([a, b], ["a"]).map((l) => l.id), ["b"]);
});

test("parseRange reads date, start and end", () => {
  assert.deepEqual(parseRange("/logs?date=2026-01-01"), { date: "2026-01-01" });
  assert.deepEqual(parseRange("/logs?start=2026-01-01&end=2026-01-30"), { start: "2026-01-01", end: "2026-01-30" });
  assert.deepEqual(parseRange("/logs/dates"), {});
});

test("mergeLogs adds in-range pending rows, skips duplicates, keeps order", () => {
  const server = [entry("s1", "2026-01-01", "left", "2026-01-01T08:00:00.000Z")];
  const out = mergeLogs(server, [entry("o1", "2026-01-01", "right", "2026-01-01T09:00:00.000Z"), entry("s1", "2026-01-01"), entry("far", "2026-03-01")], {
    start: "2026-01-01",
    end: "2026-01-31",
  });
  assert.deepEqual(out.map((l) => l.id), ["s1", "o1"]);
  assert.equal(mergeLogs(server, [], {}), server);
});

test("mergeDates counts pending logs and sorts newest first", () => {
  const server = [{ date: "2026-01-01", count: 1, left: 1, right: 0, both: 0 }];
  const out = mergeDates(server, [entry("o1", "2026-01-01", "right"), entry("o2", "2026-01-02", "both")], {});
  assert.deepEqual(out, [
    { date: "2026-01-02", count: 1, left: 0, right: 0, both: 1 },
    { date: "2026-01-01", count: 2, left: 1, right: 1, both: 0 },
  ]);
  assert.equal(server[0].count, 1, "input not mutated");
});
