// Writes docs/swara-activities.md from the map in frontend/src/lib/swaraActs.ts.
// Run from the repo: node docs/swara-activities.build.ts
import { readFileSync, writeFileSync } from "node:fs";

import { ACTS, bestSide, GROUPS, SOURCES, verdict, type Act, type SourceKey } from "../frontend/src/lib/swaraActs.ts";

const root = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), "utf8");
const KEYS = Object.keys(SOURCES) as SourceKey[];
const NAME = { left: "Left", right: "Right", both: "Both" };

const cell = (a: Act, k: SourceKey) =>
  [
    ...a.says.filter((s) => s[0] === k).map(([, side, ref, note]) => `**${NAME[side]}** ${ref}${note ? ` (${note})` : ""}`),
    ...(a.notBoth ?? []).filter((n) => n[0] === k).map(([, ref]) => `not Both ${ref}`),
  ].join("; ") || "–";
const best = (a: Act) => {
  const side = bestSide(a);
  if (!a.says.length) return "Not while both flow";
  if (!side) return "Books split";
  return NAME[side] + (verdict(a, side) === "yes" ? "" : ", mostly");
};
const head = `| Act | Side | ${KEYS.map((k) => `${SOURCES[k].short} (${SOURCES[k].unit})`).join(" | ")} |\n|---|---|${KEYS.map(() => "---|").join("")}`;
const row = (a: Act) => `| ${a.name} | ${best(a)} | ${KEYS.map((k) => cell(a, k)).join(" | ")} |`;
const grouped = new Set(GROUPS.flatMap((g) => g.acts));
const tables = [...GROUPS, { name: "Only said against", acts: ACTS.filter((a) => !grouped.has(a)) }]
  .map((g) => `### ${g.name}\n\n${head}\n${g.acts.map(row).join("\n")}`)
  .join("\n\n");
const differ = ACTS.filter((a) => new Set(a.says.map((s) => s[1])).size > 1).map((a) => `- **${a.name}**: ${best(a).toLowerCase()}. ${KEYS.map((k) => [k, cell(a, k)] as const).filter(([, c]) => c !== "–").map(([k, c]) => `${SOURCES[k].short}: ${c.replaceAll("**", "")}`).join(". ")}.`);

writeFileSync(new URL("docs/swara-activities.md", root), read("docs/swara-activities.template.md").replace("{{TABLES}}", () => tables).replace("{{DIFFER}}", () => differ.join("\n")));

console.log(`${ACTS.length} acts, ${differ.length} on which the books differ`);
