// Headings are a calm semibold with near-natural tracking. The earlier
// black-weight, tightly-tracked display face read as shouting.
export const journalTitle = { fontFamily: "Geist-SemiBold", letterSpacing: -0.5 };

export function paper(
  surface: string,
  ink: string,
  tint: string,
  muted: string,
  left: string,
  both: string,
  right: string,
  dark = false,
) {
  // Text on a side's colour: dark ink on a pale one, cream on a deep one, decided
  // for each, because one theme can have both.
  const on = (c: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1B1E26" : "#FFFDF4";
  };
  return {
    surface,
    surfaceSecondary: surface,
    surfaceTertiary: tint,
    onSurface: ink,
    onSurfaceSecondary: ink,
    onSurfaceTertiary: muted,
    surfaceInverse: ink,
    onSurfaceInverse: surface,
    brand: ink,
    brandPrimary: ink,
    onBrandPrimary: surface,
    brandSecondary: tint,
    onBrandSecondary: ink,
    brandTertiary: tint,
    onBrandTertiary: ink,
    stateLeft: left,
    stateBoth: both,
    stateRight: right,
    onStateLeft: on(left),
    onStateBoth: on(both),
    onStateRight: on(right),
    // Rules and outlines are ink at low opacity, so they separate without
    // boxing everything in.
    border: ink + "26",
    borderStrong: ink + "59",
    divider: ink + "1F",
    success: ink,
    onSuccess: surface,
    warning: ink,
    onWarning: surface,
    error: dark ? "#FF9988" : "#A61923",
    onError: dark ? surface : "#FFFFFF",
  };
}

export type Palette = ReturnType<typeof paper>;
// Each paper pairs a soft, low-glare surface with charcoal (not black) ink and
// state colours that share one lightness, so no side shouts over the others.
export const papers = {
  // The original: ice-blue moon and copper sun on charcoal. Shown as "Original"
  // (themeLabel in skins.ts); the key is what is saved on people's phones.
  Prism: paper("#20232B", "#EEF0F3", "#2C303A", "#A4ABB8", "#BFD6E6", "#B89C8C", "#B5652F", true),
  Newsprint: paper("#F6F4EE", "#2A2A27", "#EAE7DF", "#6A6964", "#4A6185", "#77738A", "#B5594C"),
  Grove: paper("#EAF3DF", "#1F3A30", "#D9E8CA", "#5A6F5E", "#3E8571", "#4F7C99", "#B8654E"),
  Blush: paper("#FBEAE8", "#4A2A3A", "#F3D8D8", "#7C5867", "#7A5CC0", "#B0508A", "#D9654F"),
  Midnight: paper("#171A2E", "#EFE9D8", "#262A45", "#A9AEC6", "#8DB0F5", "#C3A0F0", "#F58E82", true),
};
export type PaperName = keyof typeof papers;
// The user's own paper: built by the same `paper()` so every Palette key exists.
// The caller (src/lib/customTheme.ts) derives tint, muted and dark from the
// background and text colours.
export function customPalette(
  surface: string,
  ink: string,
  tint: string,
  muted: string,
  left: string,
  both: string,
  right: string,
  dark: boolean,
): Palette {
  return paper(surface, ink, tint, muted, left, both, right, dark);
}
export const paperNames = Object.keys(papers) as PaperName[];

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  pill: 999,
};

export const fonts = {
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  bold: "Geist-Bold",
  display: "Geist-SemiBold",
};

export type NostrilState = "left" | "right" | "both";

export const STATE_META: Record<
  NostrilState,
  {
    label: string;
    sub: string;
    colorKey: "stateLeft" | "stateRight" | "stateBoth";
    onColorKey: "onStateLeft" | "onStateRight" | "onStateBoth";
  }
> = {
  left: { label: "Left", sub: "Ida · Calming", colorKey: "stateLeft", onColorKey: "onStateLeft" },
  right: { label: "Right", sub: "Pingala · Active", colorKey: "stateRight", onColorKey: "onStateRight" },
  both: { label: "Both", sub: "Sushumna · Balanced", colorKey: "stateBoth", onColorKey: "onStateBoth" },
};

export const ALL_TAGS = ["Yoga", "Work", "Study", "Trading", "Social", "Exercise", "Sleep", "Food", "Stress"];

export interface BreathLog {
  id: string;
  user_id: string;
  nostril_state: NostrilState;
  // Advanced logging: the RIGHT nostril's share, 0–100 (left = 100 − blend).
  // Absent/null for logs made with the simple Left / Right / Both buttons.
  blend?: number | null;
  // Breath-pad logging: how open each nostril is, 0–100 per side, independent
  // of each other — a congested nose can be 30 / 40, which `blend` alone
  // cannot express. Absent/null for logs from every other control.
  left_open?: number | null;
  right_open?: number | null;
  mood_score: number | null;
  energy_score: number | null;
  focus_score: number | null;
  note: string | null;
  tags: string[];
  local_date: string;
  local_hour: number;
  // Minutes east of UTC when the log was made. Lets analysis re-anchor a log
  // to the solar day even after travel; absent on rows from older builds.
  tz_offset_minutes?: number | null;
  created_at: string;
  updated_at: string;
}
