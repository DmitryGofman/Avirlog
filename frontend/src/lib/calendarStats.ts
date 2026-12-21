// The Insights calendar: days, weeks, months and years of logs. Pure, so it
// runs under plain Node in tests/calendarStats.test.ts. Dates are local
// "YYYY-MM-DD" strings throughout; UTC arithmetic keeps them free of DST.
import { GAP_LIMIT_MS, type State, weekdayIndex } from "./insightsStats.ts";

export type Period = "week" | "month" | "year";

export interface CalendarLog {
  nostril_state: State;
  blend?: number | null; // Right's share, 0–100
  local_date: string;
  local_hour: number;
  tz_offset_minutes?: number | null;
  created_at: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const parts = (date: string) => date.split("-").map(Number) as [number, number, number];
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

export function shiftDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return iso(y, m, d + n);
}
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** First and last day of the period holding `anchor`. A week is the seven days ending there. */
export function periodRange(period: Period, anchor: string): { start: string; end: string } {
  const [y, m] = parts(anchor);
  if (period === "week") return { start: shiftDays(anchor, -6), end: anchor };
  if (period === "month") return { start: iso(y, m, 1), end: iso(y, m, daysInMonth(y, m)) };
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

/** The period before (-1) or after (1), never past today. */
export function stepPeriod(period: Period, anchor: string, by: -1 | 1, today: string): string {
  const [y, m, d] = parts(anchor);
  let next: string;
  if (period === "week") next = shiftDays(anchor, 7 * by);
  else {
    const t = new Date(Date.UTC(period === "year" ? y + by : y, m - 1 + (period === "month" ? by : 0), 1));
    const [ny, nm] = [t.getUTCFullYear(), t.getUTCMonth() + 1];
    next = `${ny}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
  }
  return next > today ? today : next;
}

export const canStep = (period: Period, anchor: string, by: -1 | 1, today: string, first: string | null) => {
  const { start, end } = periodRange(period, anchor);
  return by === 1 ? end < today : first !== null && start > first;
};

/** Right's share of one log: its blend, or all, none or half. */
export const rightShare = (l: Pick<CalendarLog, "nostril_state" | "blend">) =>
  typeof l.blend === "number" ? l.blend : l.nostril_state === "right" ? 100 : l.nostril_state === "left" ? 0 : 50;

/** Five steps from all Left (0) to all Right (4). */
export const leanStep = (right: number) => Math.min(4, Math.max(0, Math.floor(right / 20)));

export interface Day {
  logs: CalendarLog[];
  left: number;
  both: number;
  right: number;
  mean: number; // Right's share on average
}

export function byDay(logs: CalendarLog[]): Map<string, Day> {
  const out = new Map<string, Day>();
  for (const l of logs) {
    let d = out.get(l.local_date);
    if (!d) out.set(l.local_date, (d = { logs: [], left: 0, both: 0, right: 0, mean: 0 }));
    d.logs.push(l);
    d[l.nostril_state] += 1;
  }
  for (const d of out.values()) {
    d.logs.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    d.mean = d.logs.reduce((s, l) => s + rightShare(l), 0) / d.logs.length;
  }
  return out;
}

/**
 * Right's share in each hour of a day, null where nothing is known. A log
 * holds until the next one that day, for at most six hours; the last one
 * counts for its own hour alone.
 */
export function hoursOf(day: Day | undefined): (number | null)[] {
  const sums = Array.from({ length: 24 }, () => ({ s: 0, n: 0 }));
  const out: (number | null)[] = Array(24).fill(null);
  if (!day) return out;
  day.logs.forEach((l) => {
    const h = Math.floor(l.local_hour);
    if (h < 0 || h > 23) return;
    sums[h].s += rightShare(l);
    sums[h].n += 1;
  });
  day.logs.forEach((l, i) => {
    const next = day.logs[i + 1];
    if (!next || Date.parse(next.created_at) - Date.parse(l.created_at) > GAP_LIMIT_MS) return;
    for (let h = Math.floor(l.local_hour) + 1; h < Math.floor(next.local_hour); h++) out[h] = rightShare(l);
  });
  sums.forEach((x, h) => {
    if (x.n) out[h] = x.s / x.n;
  });
  return out;
}

/** How many days leaned each way. */
export function leanDays(days: Iterable<Day>): { left: number; even: number; right: number } {
  const n = { left: 0, even: 0, right: 0 };
  for (const d of days) n[d.mean < 50 ? "left" : d.mean > 50 ? "right" : "even"] += 1;
  return n;
}

/** Where a date sits in its month's grid, weeks starting on Monday. */
export function monthCell(date: string): { col: number; row: number } {
  const [y, m, d] = parts(date);
  const at = weekdayIndex(`${y}-${pad(m)}-01`) + d - 1;
  return { col: at % 7, row: Math.floor(at / 7) };
}

export const datesOf = (start: string, end: string): string[] => {
  const out: string[] = [];
  for (let d = start; d <= end; d = shiftDays(d, 1)) out.push(d);
  return out;
};
