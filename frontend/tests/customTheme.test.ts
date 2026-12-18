import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildCustomPalette,
  contrast,
  customDark,
  DEFAULT_CUSTOM,
  isDarkColor,
  lighten,
  darken,
  lowContrast,
  luminance,
  normalizeHex,
  parseHex,
  sanitizeCustom,
} from "../src/lib/customTheme.ts";
import { papers } from "../src/theme/theme.ts";

test("hex normalisation", () => {
  assert.equal(normalizeHex("#abc"), "#AABBCC");
  assert.equal(normalizeHex("3f7fbf"), "#3F7FBF");
  assert.equal(normalizeHex(" #3f7FBF "), "#3F7FBF");
  for (const bad of ["", "#12", "#12345", "#gggggg", "red", "#1234567"]) assert.equal(normalizeHex(bad), null);
  assert.deepEqual(parseHex("#FF8000"), [255, 128, 0]);
  assert.equal(parseHex("nope"), null);
});

test("luminance and contrast", () => {
  assert.equal(luminance("#000"), 0);
  assert.ok(Math.abs(luminance("#FFFFFF") - 1) < 1e-9);
  assert.ok(Math.abs(contrast("#000000", "#FFFFFF") - 21) < 1e-6);
  assert.ok(Math.abs(contrast("#777777", "#777777") - 1) < 1e-9);
  assert.equal(contrast("#123456", "#FEDCBA"), contrast("#FEDCBA", "#123456"));
  assert.equal(lowContrast({ background: "#777777", text: "#808080" }), true);
  assert.equal(lowContrast({ background: "#FFFFFF", text: "#000000" }), false);
  assert.equal(lowContrast(DEFAULT_CUSTOM), false);
});

test("dark detection", () => {
  assert.equal(isDarkColor("#20232B"), true);
  assert.equal(isDarkColor("#F6F4EE"), false);
  assert.equal(customDark({ ...DEFAULT_CUSTOM, background: "#FFFFFF" }), false);
  assert.equal(customDark(DEFAULT_CUSTOM), true);
});

test("lighten / darken stay valid hex", () => {
  assert.equal(darken("#FFFFFF", 0.25), "#BFBFBF");
  assert.equal(lighten("#000000", 0.5), "#808080");
});

test("sanitize fills bad fields from defaults", () => {
  const t = sanitizeCustom({ background: "#fff", text: "bogus", left: 5 });
  assert.equal(t.background, "#FFFFFF");
  assert.equal(t.text, DEFAULT_CUSTOM.text);
  assert.equal(t.left, DEFAULT_CUSTOM.left);
  assert.deepEqual(sanitizeCustom(null), DEFAULT_CUSTOM);
});

test("custom palette has every key the built-in papers have", () => {
  const want = Object.keys(papers.Prism).sort();
  for (const theme of [DEFAULT_CUSTOM, { ...DEFAULT_CUSTOM, background: "#FAF7F0", text: "#222222" }]) {
    const p = buildCustomPalette(theme);
    assert.deepEqual(Object.keys(p).sort(), want);
    for (const v of Object.values(p)) assert.match(v, /^#[0-9A-F]{6}([0-9A-F]{2})?$/i);
  }
  const p = buildCustomPalette(DEFAULT_CUSTOM);
  assert.equal(p.surface, DEFAULT_CUSTOM.background);
  assert.equal(p.onSurface, DEFAULT_CUSTOM.text);
  assert.equal(p.stateLeft, DEFAULT_CUSTOM.left);
});
