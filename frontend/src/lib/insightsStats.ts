// Pure statistics for the Insights screen. No React Native imports, so it runs
// under plain Node in tests/insightsStats.test.ts.

export type State = "left" | "right" | "both";
export const STATES: State[] = ["left", "both", "right"];

export interface StatLog {
  nostril_state: State;
  created_at: string;
  local_date: string;
  local_hour: number;
  mood_score?: number | null;
  energy_score?: number | null;
  focus_score?: number | null;
}

export type Counts = Record<State, number>;

export const GAP_LIMIT_MS = 6 * 3600 * 1000;

const emptyCounts = (): Counts => ({ left: 0, right: 0, both: 0 });

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function sortedByTime<T extends { created_at: string }>(logs: T[]): T[] {
  return [...logs].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

export const RETAP_MS = 60 * 1000;

/**
 * Taps within a minute of each other are one reading, corrected: a nose does not
 * change sides that fast. The last tap counts, at its own time. The minute runs
 * from the first tap, so steady logging is never swallowed whole. Scores and
 * tags given to an earlier tap are kept when the last one has none.
 * `skipped` holds the taps that do not count; nothing is deleted.
 */
export function settle<T extends { created_at: string }>(logs: T[]): { logs: T[]; skipped: Set<T> } {
  const out: T[] = [];
  const skipped = new Set<T>();
  let first = 0;
  let last: T | null = null;
  for (const l of sortedByTime(logs)) {
    const t = Date.parse(l.created_at);
    if (last && t - first < RETAP_MS) {
      skipped.add(last);
      const was = out[out.length - 1] as Record<string, unknown>;
      const now = { ...l } as Record<string, unknown>;
      for (const k of ["mood_score", "energy_score", "focus_score"]) now[k] = now[k] ?? was[k];
      if (Array.isArray(was.tags) && Array.isArray(now.tags)) now.tags = [...new Set([...was.tags, ...now.tags])];
      out[out.length - 1] = now as T;
    } else {
      first = t;
      out.push(l);
    }
    last = l;
  }
  return { logs: out, skipped };
}

/**
 * Milliseconds on each side in one day: a log holds until the next. The last
 * one holds until now, or on a day gone by until midnight, six hours at most.
 */
export function timeOnEachSide(logs: { nostril_state: State; created_at: string }[], date: string, today: string, now: number): Counts {
  const out = emptyCounts();
  const s = [...logs].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (!s.length) return out;
  const last = Date.parse(s[s.length - 1].created_at);
  const [y, m, d] = date.split("-").map(Number);
  const end = date === today ? now : Math.min(new Date(y, m - 1, d + 1).getTime(), last + GAP_LIMIT_MS);
  s.forEach((l, i) => {
    const to = i + 1 < s.length ? Date.parse(s[i + 1].created_at) : end;
    out[l.nostril_state] += Math.max(0, to - Date.parse(l.created_at));
  });
  // Only just logged: that side is all there is to show.
  if (out.left + out.right + out.both === 0) out[s[s.length - 1].nostril_state] = 1;
  return out;
}

export interface SwitchStats {
  switches: number;
  intervals: number;
  avgMs: number | null;
  medianMs: number | null;
  uncertaintyMs: number | null;
}

// A switch is a change of state between consecutive logs, timed at the log
// that first shows the new state. Time is never counted across a gap > 6 h.
export function switchStats(logs: StatLog[]): SwitchStats {
  const s = sortedByTime(logs);
  const gaps: number[] = [];
  const intervals: number[] = [];
  let switches = 0;
  let lastSwitch: number | null = null;
  for (let i = 1; i < s.length; i++) {
    const t0 = Date.parse(s[i - 1].created_at);
    const t1 = Date.parse(s[i].created_at);
    const gap = t1 - t0;
    if (!(gap >= 0)) continue;
    if (gap > GAP_LIMIT_MS) {
      lastSwitch = null;
      continue;
    }
    gaps.push(gap);
    if (s[i].nostril_state !== s[i - 1].nostril_state) {
      switches += 1;
      if (lastSwitch != null) intervals.push(t1 - lastSwitch);
      lastSwitch = t1;
    }
  }
  const enough = switches >= 2 && intervals.length > 0;
  return {
    switches,
    intervals: intervals.length,
    avgMs: enough ? intervals.reduce((a, b) => a + b, 0) / intervals.length : null,
    medianMs: enough ? median(intervals) : null,
    uncertaintyMs: median(gaps),
  };
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function hourlyShares(logs: StatLog[]): Counts[] {
  const out = Array.from({ length: 24 }, emptyCounts);
  for (const l of logs) {
    const h = Math.floor(l.local_hour);
    if (h >= 0 && h < 24) out[h][l.nostril_state] += 1;
  }
  return out;
}

// Index 0 = Monday ... 6 = Sunday.
export function weekdayIndex(localDate: string): number {
  const [y, m, d] = localDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return (dow + 6) % 7;
}

export function weekdayShares(logs: StatLog[]): Counts[] {
  const out = Array.from({ length: 7 }, emptyCounts);
  for (const l of logs) out[weekdayIndex(l.local_date)][l.nostril_state] += 1;
  return out;
}

export interface Scores {
  mood: number;
  energy: number;
  focus: number;
}

export interface RadarData {
  total: number;
  share: Counts; // 0..1
  scores: Record<State, Scores | null> | null; // each 0..1
}

export function radarAxes(logs: StatLog[]): RadarData {
  const counts = emptyCounts();
  for (const l of logs) counts[l.nostril_state] += 1;
  const total = logs.length;
  const share: Counts = {
    left: total ? counts.left / total : 0,
    right: total ? counts.right / total : 0,
    both: total ? counts.both / total : 0,
  };
  const sums: Record<State, { m: number[]; e: number[]; f: number[] }> = {
    left: { m: [], e: [], f: [] },
    right: { m: [], e: [], f: [] },
    both: { m: [], e: [], f: [] },
  };
  let any = false;
  for (const l of logs) {
    const b = sums[l.nostril_state];
    if (l.mood_score != null) {
      b.m.push(l.mood_score);
      any = true;
    }
    if (l.energy_score != null) {
      b.e.push(l.energy_score);
      any = true;
    }
    if (l.focus_score != null) {
      b.f.push(l.focus_score);
      any = true;
    }
  }
  const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length / 10 : 0);
  let scores: RadarData["scores"] = null;
  if (any) {
    scores = { left: null, right: null, both: null };
    for (const s of STATES) {
      const b = sums[s];
      if (b.m.length + b.e.length + b.f.length > 0) {
        scores[s] = { mood: mean(b.m), energy: mean(b.e), focus: mean(b.f) };
      }
    }
  }
  return { total, share, scores };
}

export interface DayShare {
  date: string;
  total: number;
  share: Counts; // 0..1
}

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

// Last `days` local dates ending at `endDate` (inclusive), oldest first.
export function dailyTimeline(logs: StatLog[], days: number, endDate?: string): DayShare[] {
  const end =
    endDate ?? logs.reduce((mx, l) => (l.local_date > mx ? l.local_date : mx), "0000-00-00");
  if (end === "0000-00-00") return [];
  const out: DayShare[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const c = emptyCounts();
    for (const l of logs) if (l.local_date === date) c[l.nostril_state] += 1;
    const total = c.left + c.right + c.both;
    out.push({
      date,
      total,
      share: {
        left: total ? c.left / total : 0,
        right: total ? c.right / total : 0,
        both: total ? c.both / total : 0,
      },
    });
  }
  return out;
}
