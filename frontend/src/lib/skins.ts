// The two skins (Flags and Split), the three cloths a flag can be made of, and
// how a colour theme dresses them. Pure colour maths: the Log screen, the
// Settings previews, the widgets and the watch all take their colours from
// here, so they cannot drift apart.
import { contrast, darken, lighten, luminance, mix, type CustomTheme } from "./customTheme.ts";
import { papers, type NostrilState, type PaperName } from "../theme/theme.ts";

// "banners" is the stored name of the Flags skin since before it was the main one.
export type Skin = "banners" | "split";
export type ClothKind = "stitched" | "linen" | "silk";
export const CLOTHS: { id: ClothKind; name: string; about: string }[] = [
  { id: "stitched", name: "Stitched", about: "Heavy cloth with a sewn border" },
  { id: "linen", name: "Linen", about: "Flat colour, woven, with a fringe" },
  { id: "silk", name: "Silk", about: "Light and glossy, moves the most" },
];

/** Anything saved by an older version (the circles were "prism") opens on Flags. */
export function parseSkin(saved: unknown): Skin {
  return saved === "split" ? "split" : "banners";
}

export interface Hue {
  /** Cloth colour at the rod and at the hem. */
  top: string;
  hem: string;
  /** Emblem and lettering. */
  ink: string;
  /** Border stitching. */
  edge: string;
}
type Sides<T> = Record<NostrilState, T>;

// The original artwork, one set per cloth.
const ORIGINAL: Record<ClothKind, Sides<Hue>> = {
  stitched: {
    left: { top: "#4A509A", hem: "#282250", ink: "#EFEBF8", edge: "#8E93C4" },
    right: { top: "#9A5040", hem: "#5A2824", ink: "#F5E3BE", edge: "#E0A88F" },
    both: { top: "#625E70", hem: "#363240", ink: "#EFEBF8", edge: "#C9C4D4" },
  },
  linen: {
    left: { top: "#35568A", hem: "#2B4774", ink: "#EFE7D6", edge: "#EFE7D6" },
    right: { top: "#B25534", hem: "#974427", ink: "#F3E6D2", edge: "#F3E6D2" },
    both: { top: "#DCD2BE", hem: "#CABFA8", ink: "#43404A", edge: "#43404A" },
  },
  silk: {
    left: { top: "#6C9FE0", hem: "#2C3C8C", ink: "#F2F7FF", edge: "#F2F7FF" },
    right: { top: "#F59C58", hem: "#A52E3E", ink: "#FFF0DC", edge: "#FFF0DC" },
    both: { top: "#F1EBF6", hem: "#A89EC4", ink: "#3B3654", edge: "#3B3654" },
  },
};
const ORIGINAL_SPLIT: Sides<string> = { left: "#23507C", both: "#C9C4D4", right: "#B04F28" };

export const INK_DARK = "#1D2733";
export const INK_LIGHT = "#FFFFFF";
/** Text on a fill: whichever of the two inks stands out more. */
export function inkOn(fill: string): string {
  const l = luminance(fill);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance(INK_DARK) + 0.05) ? INK_LIGHT : INK_DARK;
}

/** One flag cut from a chosen colour, in the manner of each cloth. */
export function dye(cloth: ClothKind, base: string): Hue {
  const [top, hem] =
    cloth === "stitched"
      ? [lighten(base, 0.08), darken(base, 0.34)]
      : cloth === "linen"
        ? [base, darken(base, 0.14)]
        : [lighten(base, 0.12), darken(base, 0.32)];
  // Emblem and name sit in the upper half. Pale thread looks right on cloth, so
  // it is used wherever it reads (3:1, for large letters); deep thread otherwise.
  const at = mix(top, hem, 0.15);
  const [pale, deep] = [lighten(base, 0.88), darken(base, 0.8)];
  const dark = contrast(pale, at) >= 3;
  const ink = dark ? pale : deep;
  return { top, hem, ink, edge: dark ? lighten(base, 0.5) : darken(base, 0.4) };
}

export interface Look {
  flags: Sides<Hue>;
  split: Sides<string>;
}

/** The colours of both skins under a theme. "Prism" is the original artwork. */
export function lookFor(theme: PaperName | "Custom", cloth: ClothKind, custom: CustomTheme): Look {
  if (theme === "Prism") return { flags: ORIGINAL[cloth], split: ORIGINAL_SPLIT };
  const p = theme === "Custom" ? null : papers[theme];
  const base: Sides<string> = p
    ? { left: p.stateLeft, both: p.stateBoth, right: p.stateRight }
    : { left: custom.flagLeft, both: custom.flagBoth, right: custom.flagRight };
  return {
    flags: { left: dye(cloth, base.left), both: dye(cloth, base.both), right: dye(cloth, base.right) },
    split: p ? base : { left: custom.splitLeft, both: custom.splitBoth, right: custom.splitRight },
  };
}

// ---- Theme names and starting points ---------------------------------------
// "Prism" is only the stored key of the original theme: there are no lenses any
// more, so it is not shown.
export function themeLabel(name: PaperName | "Custom"): string {
  return name === "Prism" ? "Original" : name;
}

// The sky's own hue: choosing it leaves the valley in its real colours.
export const NATURAL_SKY = "#5B7187";
const SKY_HUE: Record<PaperName, string> = {
  Prism: NATURAL_SKY,
  Newsprint: "#8C8A84",
  Grove: "#3E8F6E",
  Blush: "#D0708F",
  Midnight: "#4A50B0",
};

/** Every custom colour, taken from a built-in theme: the place to start from. */
export function customFrom(name: PaperName): CustomTheme {
  const p = papers[name];
  const look = lookFor(name, "stitched", {} as CustomTheme);
  const orig = name === "Prism";
  return {
    background: p.surface,
    text: p.onSurface,
    left: p.stateLeft,
    both: p.stateBoth,
    right: p.stateRight,
    flagLeft: orig ? "#434891" : p.stateLeft,
    flagBoth: orig ? "#5A5667" : p.stateBoth,
    flagRight: orig ? "#914B3C" : p.stateRight,
    splitLeft: look.split.left,
    splitBoth: look.split.both,
    splitRight: look.split.right,
    sky: SKY_HUE[name],
  };
}
