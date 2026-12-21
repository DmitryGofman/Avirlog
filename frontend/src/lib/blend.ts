// Blend logging: instead of a discrete Left / Right / Both tap, "Advanced
// logging" records how open each nostril is as a single number — the RIGHT
// nostril's share, 0–100 (so left share is 100 − right). Everything else in the
// app still works off nostril_state, which we derive from the blend here.
import type { NostrilState } from "@/src/theme/theme";

// Near-even splits read as balanced (Sushumna); otherwise the fuller side wins.
export function blendToState(rightPct: number): NostrilState {
  if (rightPct >= 55) return "right";
  if (rightPct <= 45) return "left";
  return "both";
}

// A discrete state, placed on the 0–100 scale for seeding the slider.
export function stateToBlend(state: NostrilState): number {
  return state === "right" ? 100 : state === "left" ? 0 : 50;
}

// Advanced logging with each side by itself: how open each nostril is, 0–100,
// not adding up to anything. `blend` stays the balance between them, so every
// chart keeps working on these logs.
export interface SidesLog {
  blend: number;
  left_open: number;
  right_open: number;
}

const snap5 = (v: number) => Math.max(0, Math.min(100, Math.round(v / 5) * 5));

/** From the two flags, each pulled by itself. */
export function sidesLog(left: number, right: number): SidesLog {
  const total = left + right;
  return { blend: total > 0 ? snap5((right / total) * 100) : 50, left_open: left, right_open: right };
}

/**
 * From the Split disc: the balance (Right's share) and how open the more open
 * side is. The other side scales down with the balance; at 50 they match.
 */
export function sidesFrom(balance: number, level: number): SidesLog {
  return {
    blend: balance,
    left_open: snap5((level * Math.min(50, 100 - balance)) / 50),
    right_open: snap5((level * Math.min(50, balance)) / 50),
  };
}
