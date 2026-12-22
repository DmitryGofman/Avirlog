// What the reminder settings mean for a day: which hours are awake, and how
// many reminders fall in them.
export interface DayPlan {
  quiet: boolean;
  /** Minutes after midnight. */
  start: number;
  end: number;
  intervalSeconds: number;
}

/** Whether reminders are paused at a minute of the day. The pause may cross midnight. */
export function asleepAt(minute: number, p: DayPlan): boolean {
  if (!p.quiet || p.start === p.end) return false;
  return p.start < p.end ? minute >= p.start && minute < p.end : minute >= p.start || minute < p.end;
}

/** The paused stretches, as pieces within one day. */
export function asleepSpans(p: DayPlan): [number, number][] {
  if (!p.quiet || p.start === p.end) return [];
  const pieces: [number, number][] = p.start < p.end ? [[p.start, p.end]] : [[0, p.end], [p.start, 1440]];
  return pieces.filter(([a, b]) => b > a);
}

export function remindersPerDay(p: DayPlan): number {
  const asleep = asleepSpans(p).reduce((sum, [a, b]) => sum + b - a, 0);
  return Math.floor(((1440 - asleep) * 60) / p.intervalSeconds);
}
