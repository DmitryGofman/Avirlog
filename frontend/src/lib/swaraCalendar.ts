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
