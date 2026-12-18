// Shapes the /research/summary response for display. Pure; tested with plain Node.

export interface ResearchSummary {
  available: boolean;
  participants: number;
  logs?: number;
  share?: { left: number; right: number; both: number };
}

export interface ShareRow {
  key: "left" | "both" | "right";
  percent: number;
}

/**
 * The contract does not say whether `share` is a 0-1 fraction or a 0-100
 * percentage. Accept both: if the three values sum to about 1 they are
 * fractions, otherwise percentages.
 */
export function shareRows(share: { left: number; right: number; both: number }): ShareRow[] {
  const vals = [share.left, share.both, share.right].map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const sum = vals.reduce((a, b) => a + b, 0);
  const scale = sum > 0 && sum <= 1.5 ? 100 : 1;
  const keys: ShareRow["key"][] = ["left", "both", "right"];
  return keys.map((key, i) => ({ key, percent: Math.round(vals[i] * scale) }));
}

export function isSummary(x: unknown): x is ResearchSummary {
  return !!x && typeof x === "object" && typeof (x as ResearchSummary).available === "boolean";
}
