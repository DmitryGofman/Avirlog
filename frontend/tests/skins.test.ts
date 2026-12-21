import { sidesFrom, sidesLog } from "../src/lib/blend.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { contrast, DEFAULT_CUSTOM } from "../src/lib/customTheme.ts";
import { flagArt } from "../src/lib/flagArt.ts";
import { sinceText } from "../src/lib/since.ts";
import { CLOTHS, customFrom, inkOn, lookFor, parseSkin } from "../src/lib/skins.ts";
import { edgeStops, restingShare, shareAt, WAVE, wavePath } from "../src/lib/splitGeometry.ts";
import { paperNames } from "../src/theme/theme.ts";

const SIDES = ["left", "both", "right"] as const;

test("a phone that had the circles opens on Flags", () => {
  assert.equal(parseSkin("prism"), "banners");
  assert.equal(parseSkin(""), "banners");
  assert.equal(parseSkin("banners"), "banners");
  assert.equal(parseSkin("split"), "split");
});

test("lettering reads on every cloth, theme and side", () => {
  for (const theme of [...paperNames, "Custom"] as const)
    for (const { id } of CLOTHS) {
      const look = lookFor(theme, id, DEFAULT_CUSTOM);
      for (const s of SIDES) {
        const c = contrast(look.flags[s].ink, look.flags[s].top);
        // Large lettering (27 pt); the original silk is pale by design.
        assert.ok(c >= (theme === "Prism" && id === "silk" ? 1.8 : 2.5), `${theme} ${id} ${s}: ${c.toFixed(2)}`);
        assert.ok(contrast(inkOn(look.split[s]), look.split[s]) >= 4, `${theme} split ${s}`);
        const art = flagArt(s, id, look.flags[s]);
        assert.ok(!JSON.stringify(art).includes("NaN"));
        assert.ok(!JSON.stringify(art).includes("undefined"));
      }
    }
});

test("starting a custom theme from the original gives the defaults", () => {
  assert.deepEqual(customFrom("Prism"), DEFAULT_CUSTOM);
});

test("split: the open side is wider, and 0 and 100 are really full", () => {
  assert.ok(restingShare("left") > 50 && restingShare("right") < 50);
  assert.equal(restingShare("both"), 50);
  assert.equal(restingShare(null), 50);
  const { to } = edgeStops(390);
  assert.ok(to[0] <= -WAVE && to[3] >= 390 + WAVE);
  assert.deepEqual([-40, 0, 195, 390, 900].map((x) => shareAt(x, 390)), [0, 0, 50, 100, 100]);
  assert.equal(shareAt(390 * 0.83, 390), 85);
  assert.ok(!wavePath(600, 420, 400, false).includes("NaN"));
});

test("how long the open side has been open", () => {
  const at = (m: number) => new Date(m * 60000).toISOString();
  assert.equal(sinceText([], 0), "No logs yet today");
  const logs = [
    { nostril_state: "left" as const, created_at: at(0) },
    { nostril_state: "right" as const, created_at: at(60) },
    { nostril_state: "right" as const, created_at: at(120) },
  ];
  assert.equal(sinceText(logs, 185 * 60000), "Right for 2 h 5 min");
  assert.equal(sinceText(logs.slice(0, 2), 60.5 * 60000), "Right, just now");
});

test("each side by itself: the balance and both openings", () => {
  assert.deepEqual(sidesLog(20, 50), { blend: 70, left_open: 20, right_open: 50 });
  assert.deepEqual(sidesLog(0, 0), { blend: 50, left_open: 0, right_open: 0 });
  assert.deepEqual(sidesFrom(50, 40), { blend: 50, left_open: 40, right_open: 40 });
  assert.deepEqual(sidesFrom(100, 80), { blend: 100, left_open: 0, right_open: 80 });
});
