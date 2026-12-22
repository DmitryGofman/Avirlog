import assert from "node:assert/strict";
import test from "node:test";

import { contrast, DEFAULT_CUSTOM } from "../src/lib/customTheme.ts";
import { nightLook, nightPalette, nightTint } from "../src/lib/finish.ts";
import { CLOTHS, inkOn, lookFor } from "../src/lib/skins.ts";
import { paperNames, papers } from "../src/theme/theme.ts";

test("true dark is black, and every side still reads on it", () => {
  for (const name of paperNames) {
    const p = nightPalette(papers[name]);
    assert.equal(p.surface, "#000000");
    for (const c of [p.stateLeft, p.stateBoth, p.stateRight, p.onSurfaceTertiary]) assert.ok(contrast(c, "#000000") >= 4.5, name + c);
  }
});

test("dimmed skins keep readable emblems and names", () => {
  for (const name of [...paperNames, "Custom" as const])
    for (const { id } of CLOTHS) {
      const look = nightLook(lookFor(name, id, DEFAULT_CUSTOM));
      for (const s of ["left", "both", "right"] as const) {
        assert.ok(contrast(look.flags[s].ink, look.flags[s].top) >= 3, `${name} ${id} ${s}`);
        assert.ok(contrast(inkOn(look.split[s]), look.split[s]) >= 4, `${name} split ${s}`);
      }
    }
});

test("the night sky is dimmer than the day's", () => {
  assert.equal(nightTint({ color: "#000000", amount: 0, dim: 1 }).dim, 0.6);
});
