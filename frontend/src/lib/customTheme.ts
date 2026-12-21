// The user's own colour theme ("Custom"): pure colour maths and the palette
// builder here, storage and the live hook in customThemeStore.ts.
import { customPalette, type Palette } from "../theme/theme.ts";

export interface CustomTheme {
  background: string;
  text: string;
  left: string;
  both: string;
  right: string;
  flagLeft: string;
  flagBoth: string;
  flagRight: string;
  splitLeft: string;
  splitBoth: string;
  splitRight: string;
  // The hue the valley sky leans toward; NATURAL_SKY (skins.ts) leaves it alone.
  sky: string;
}

// The original theme's colours (the same as customFrom("Prism") in skins.ts).
export const DEFAULT_CUSTOM: CustomTheme = {
  background: "#20232B",
  text: "#EEF0F3",
  left: "#BFD6E6",
  both: "#B89C8C",
  right: "#B5652F",
  flagLeft: "#434891",
  flagBoth: "#5A5667",
  flagRight: "#914B3C",
  splitLeft: "#23507C",
  splitBoth: "#C9C4D4",
  splitRight: "#B04F28",
  sky: "#5B7187",
};

export const CUSTOM_KEYS = Object.keys(DEFAULT_CUSTOM) as (keyof CustomTheme)[];

/** `#rgb` / `#rrggbb` (any case, `#` optional) to `#RRGGBB`, or null. */
export function normalizeHex(input: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return "#" + h.toUpperCase();
}

export function parseHex(hex: string): [number, number, number] | null {
  const n = normalizeHex(hex);
  if (!n) return null;
  return [1, 3, 5].map((i) => parseInt(n.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex([r, g, b]: number[]): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

/** WCAG relative luminance, 0..1. */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const MIN_CONTRAST = 4.5;
export function lowContrast(theme: Pick<CustomTheme, "background" | "text">): boolean {
  return contrast(theme.background, theme.text) < MIN_CONTRAST;
}

/** Dark when white text would read better on it than black. */
export function isDarkColor(hex: string): boolean {
  return luminance(hex) < 0.179;
}

/** Linear blend: amount 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, amount: number): string {
  const x = parseHex(a) ?? [0, 0, 0];
  const y = parseHex(b) ?? [0, 0, 0];
  return toHex(x.map((v, i) => v + (y[i] - v) * amount));
}

export const darken = (hex: string, amount: number) => mix(hex, "#000000", amount);
export const lighten = (hex: string, amount: number) => mix(hex, "#FFFFFF", amount);

/** Fill any missing or invalid field from the defaults. */
export function sanitizeCustom(raw: unknown): CustomTheme {
  const out = { ...DEFAULT_CUSTOM };
  if (raw && typeof raw === "object") {
    for (const k of CUSTOM_KEYS) {
      const v = (raw as Record<string, unknown>)[k];
      const n = typeof v === "string" ? normalizeHex(v) : null;
      if (n) out[k] = n;
    }
  }
  return out;
}

export function customDark(theme: CustomTheme): boolean {
  return isDarkColor(theme.background);
}

export function buildCustomPalette(theme: CustomTheme): Palette {
  const t = sanitizeCustom(theme);
  return customPalette(
    t.background,
    t.text,
    mix(t.background, t.text, 0.1),
    mix(t.text, t.background, 0.35),
    t.left,
    t.both,
    t.right,
    customDark(t),
  );
}
