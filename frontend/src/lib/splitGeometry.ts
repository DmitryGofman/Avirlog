// Where things sit on the Split skin. One axis: `size` is the field's length
// along it, `left` is Left's share, 0–100.

/** Where the edge rests after a tap: the side open now has the most room. */
export function restingShare(state: "left" | "both" | "right" | null): number {
  return state === "left" ? 66 : state === "right" ? 34 : 50;
}

/** How far the wave swings either side of its middle line. */
export const WAVE = 15;

/**
 * Stops for the edge's position. It runs in step with the share, then clears
 * the end completely at 0 and 100, so a full side really is full.
 */
export function edgeStops(size: number): { at: number[]; to: number[] } {
  const over = WAVE + 6;
  return { at: [0, 8, 92, 100], to: [-over, size * 0.08, size * 0.92, size + over] };
}

/** The share under a finger at `pos`, in steps of 5. */
export function shareAt(pos: number, size: number): number {
  const f = Math.max(0, Math.min(1, pos / Math.max(1, size)));
  return Math.round((f * 100) / 5) * 5;
}

/**
 * The wavy side of the right-hand field: a shape `length + period` long whose
 * edge repeats every `period`, so sliding it by one period loops unseen.
 */
export function wavePath(length: number, period: number, depth: number, stacked: boolean): string {
  const p = (along: number, across: number) => (stacked ? `${along} ${across}` : `${across} ${along}`);
  const q = period / 4;
  // A cubic whose handles are 0.3642 of the quarter-to-quarter span follows a sine closely.
  const k = period * 0.1821;
  let d = `M${p(0, WAVE)}`;
  const end = length + 2 * period;
  for (let y = 0; y < end; y += period) {
    d += `C${p(y + q - k * 0.55, 2 * WAVE)} ${p(y + q + k * 0.55, 2 * WAVE)} ${p(y + 2 * q, WAVE)}`;
    d += `C${p(y + 3 * q - k * 0.55, 0)} ${p(y + 3 * q + k * 0.55, 0)} ${p(y + 4 * q, WAVE)}`;
  }
  return d + `L${p(end, depth)}L${p(0, depth)}Z`;
}
