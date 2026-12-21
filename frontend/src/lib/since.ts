// "Right for 2 h 5 min": how long the side open now has been open, by the logs.
import type { NostrilState } from "../theme/theme.ts";

const NAME: Record<NostrilState, string> = { left: "Left", right: "Right", both: "Both" };

export function durationText(minutes: number): string {
  const m = Math.floor(minutes);
  const h = Math.floor(m / 60);
  if (!h) return `${m} min`;
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** `logs` are one day's, oldest first. The stretch starts at the first of the
 * run of equal logs that ends the list. */
export function sinceText(logs: { nostril_state: NostrilState; created_at: string }[], now: number): string {
  if (!logs.length) return "No logs yet today";
  let i = logs.length - 1;
  const state = logs[i].nostril_state;
  while (i > 0 && logs[i - 1].nostril_state === state) i--;
  const minutes = (now - Date.parse(logs[i].created_at)) / 60000;
  if (!Number.isFinite(minutes) || minutes < 1) return `${NAME[state]}, just now`;
  return `${NAME[state]} for ${durationText(minutes)}`;
}
