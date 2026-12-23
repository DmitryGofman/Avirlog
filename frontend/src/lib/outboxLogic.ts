// Pure rules for the offline outbox: which failures are worth queueing, how an
// entry is built, and how pending rows are merged into server responses.
// No React Native, storage or network: tested with plain Node.
import { settle } from "./insightsStats.ts";

export interface OutboxLog {
  id: string;
  user_id: string;
  nostril_state: string;
  blend: number | null;
  left_open: number | null;
  right_open: number | null;
  mood_score: number | null;
  energy_score: number | null;
  focus_score: number | null;
  note: string | null;
  tags: string[];
  local_date: string;
  local_hour: number;
  tz_offset_minutes: number | null;
  created_at: string;
  updated_at: string;
}

export interface DateRow {
  date: string;
  count: number;
  left: number;
  right: number;
  both: number;
}

export interface Range {
  date?: string;
  start?: string;
  end?: string;
}

/** Status 0 = timeout / unreachable (see api.ts); 5xx = server trouble. 4xx are real rejections. */
export function isRetryableStatus(status: unknown): boolean {
  return typeof status === "number" && (status === 0 || status >= 500);
}

export function buildOutboxEntry(
  body: Record<string, any>,
  userId: string,
  nowIso: string,
  newId: () => string,
  nowHour: number,
): OutboxLog {
  return {
    id: body.id || newId(),
    user_id: userId,
    nostril_state: body.nostril_state,
    blend: body.blend ?? null,
    left_open: body.left_open ?? null,
    right_open: body.right_open ?? null,
    mood_score: body.mood_score ?? null,
    energy_score: body.energy_score ?? null,
    focus_score: body.focus_score ?? null,
    note: body.note ?? null,
    tags: body.tags ?? [],
    local_date: body.local_date,
    local_hour: body.local_hour ?? nowHour,
    tz_offset_minutes: body.tz_offset_minutes ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

/** Add an entry unless one with the same id is already queued. */
export function appendEntry(outbox: OutboxLog[], entry: OutboxLog): OutboxLog[] {
  return outbox.some((l) => l.id === entry.id) ? outbox : [...outbox, entry];
}

export function removeConfirmed(outbox: OutboxLog[], ids: Iterable<string>): OutboxLog[] {
  const gone = new Set(ids);
  return outbox.filter((l) => !gone.has(l.id));
}

export function inRange(log: { local_date: string }, r: Range): boolean {
  if (r.date) return log.local_date === r.date;
  if (r.start && r.end) return log.local_date >= r.start && log.local_date <= r.end;
  return true;
}

export function parseRange(path: string): Range {
  const qs = path.split("?")[1];
  const out: Range = {};
  if (!qs) return out;
  for (const part of qs.split("&")) {
    const [k, v] = part.split("=");
    if (k === "date" || k === "start" || k === "end") out[k] = decodeURIComponent(v ?? "");
  }
  return out;
}

/** Server logs plus pending ones in range, de-duplicated by id, oldest first. */
export function mergeLogs<T extends { id: string; created_at: string; local_date: string }>(
  server: T[],
  outbox: (T | OutboxLog)[],
  r: Range,
): T[] {
  const seen = new Set(server.map((l) => l.id));
  const extra = outbox.filter((l) => !seen.has(l.id) && inRange(l, r)) as T[];
  if (extra.length === 0) return server;
  return [...server, ...extra].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}

/** Per-day counts including pending logs, newest day first. */
export function mergeDates(server: DateRow[], outbox: OutboxLog[], r: Range): DateRow[] {
  const byDate = new Map<string, DateRow>(server.map((d) => [d.date, { ...d }]));
  let touched = false;
  // Quick taps waiting to be sent are one reading too, day by day.
  const days = new Map<string, OutboxLog[]>();
  for (const l of outbox) if (inRange(l, r)) days.set(l.local_date, [...(days.get(l.local_date) ?? []), l]);
  for (const l of [...days.values()].flatMap((day) => settle(day).logs)) {
    const st = l.nostril_state;
    if (st !== "left" && st !== "right" && st !== "both") continue;
    const row = byDate.get(l.local_date) ?? { date: l.local_date, count: 0, left: 0, right: 0, both: 0 };
    row.count += 1;
    row[st] += 1;
    byDate.set(l.local_date, row);
    touched = true;
  }
  if (!touched) return server;
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function chunkEntries<T>(items: readonly T[], size = 500): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
