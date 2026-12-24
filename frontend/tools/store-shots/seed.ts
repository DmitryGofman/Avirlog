// Fills a simulator's copy of the app with three months of made-up logs, so the
// App Store screenshots show the app in use. Writes AsyncStorage's own files:
//   node seed.ts <app data folder> <split|banners> <glass|plain>
// With "watch" as the only argument it prints the look the watch app reads.
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { DEFAULT_CUSTOM } from "../../src/lib/customTheme.ts";
import { lookFor } from "../../src/lib/skins.ts";

if (process.argv[2] === "watch") {
  const look = lookFor("Prism", "stitched", DEFAULT_CUSTOM);
  console.log(JSON.stringify({ skin: "split", cloth: "stitched", flags: look.flags, split: look.split }));
  process.exit(0);
}

const [dir, skin, finish] = process.argv.slice(2);
let s = 11;
const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pad = (n: number) => String(n).padStart(2, "0");
const now = Date.now();
const logs: object[] = [];
for (let day = 90; day >= 0; day--) {
  const wake = new Date(now);
  wake.setDate(wake.getDate() - day);
  wake.setHours(7, Math.floor(r() * 40), 0, 0);
  const sleep = new Date(wake).setHours(22, 30);
  // Some days lean to one side, as real ones do.
  const lean = [0.8, 0.25, 0.55, 0.75, 0.2][day % 5];
  let side = r() < lean ? "right" : "left";
  for (let t = wake.getTime(); t < sleep && t < now - 25 * 60e3; t += (55 + r() * 60) * 60e3) {
    const at = new Date(t);
    const state = r() < 0.1 ? "both" : side;
    const lift = state === "right" ? 1 : 0;
    logs.push({
      id: `s${logs.length}`,
      user_id: "local",
      nostril_state: state,
      blend: null,
      mood_score: 6 + Math.floor(r() * 3),
      energy_score: 5 + lift + Math.floor(r() * 3),
      focus_score: 5 + lift + Math.floor(r() * 3),
      note: null,
      tags: [],
      local_date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
      local_hour: at.getHours(),
      tz_offset_minutes: -at.getTimezoneOffset(),
      created_at: at.toISOString(),
      updated_at: at.toISOString(),
    });
    // Mornings lean right, evenings left, so the clock in Insights has a shape.
    const byHour = at.getHours() < 12 ? 0.25 : at.getHours() > 16 ? -0.25 : 0;
    if (r() < 0.75) side = r() < lean + byHour ? "right" : "left";
  }
}

const store = join(dir, "Library/Application Support/com.avirlog.app/RCTAsyncLocalStorage_V1");
rmSync(store, { recursive: true, force: true });
mkdirSync(store, { recursive: true });
const manifest: Record<string, string | null> = {
  avirlog_onboarding_v1: "true",
  avirlog_log_style: JSON.stringify(skin),
  avirlog_device_prefs: JSON.stringify(JSON.stringify({ liquid_glass: finish === "glass" })),
  avirlog_local_logs: null, // long values live in a file named after the key's MD5
};
writeFileSync(join(store, createHash("md5").update("avirlog_local_logs").digest("hex")), JSON.stringify(JSON.stringify(logs)));
writeFileSync(join(store, "manifest.json"), JSON.stringify(manifest));
console.log(`${logs.length} logs`);
