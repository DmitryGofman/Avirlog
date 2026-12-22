// The timetable of the Shiva Svarodaya: which side is said to flow at sunrise on
// each day of the moon. Tradition, not a measurement: the app shows it as
// something to compare with your own log. Pure logic (tests/swaraCalendar.test.ts).

/** Lunar day, 0–29, from the moon's phase (0 = new, 0.5 = full). */
export function lunarDay(phase: number): number {
  return Math.min(29, Math.max(0, Math.floor((((phase % 1) + 1) % 1) * 30)));
}

/**
 * The side said to flow at sunrise. Sides change every three lunar days. The
 * bright half (new to full) starts with the moon's side, left; the dark half
 * with the sun's, right.
 */
export function sunriseSide(day: number): "left" | "right" {
  const bright = day < 15;
  const third = Math.floor((day % 15) / 3);
  return (third % 2 === 0) === bright ? "left" : "right";
}

/** The side said to flow `hours` after sunrise: an hour each, in turn. */
export function sideAfterSunrise(day: number, hours: number): "left" | "right" {
  const first = sunriseSide(day);
  return Math.floor(hours) % 2 === 0 ? first : first === "left" ? "right" : "left";
}

/**
 * How often the timetable named the side that was logged. Readings of "both" are
 * left out, because the table has no answer for them. Hours run from the last
 * sunrise, so a reading before dawn belongs to the day before.
 */
export function timetableMatch(
  logs: { nostril_state: string; created_at: string }[],
  sunriseOn: (day: Date) => Date | null,
  phaseAt: (t: Date) => number,
): { hits: number; total: number } {
  let hits = 0;
  let total = 0;
  for (const l of logs) {
    if (l.nostril_state !== "left" && l.nostril_state !== "right") continue;
    const t = new Date(l.created_at);
    let rise = sunriseOn(t);
    if (rise && rise > t) rise = sunriseOn(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1, 12));
    if (!rise || rise > t) continue;
    total++;
    if (sideAfterSunrise(lunarDay(phaseAt(rise)), (t.getTime() - rise.getTime()) / 3600000) === l.nostril_state) hits++;
  }
  return { hits, total };
}
