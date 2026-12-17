import { Platform } from "react-native";

export const journalTitle = {
  fontFamily: Platform.select({ ios: "Georgia", web: "Georgia, 'Liberation Serif', serif", default: "serif" }),
  letterSpacing: -0.6,
};

export const palettes = {
  light: {
    surface: "#F7F7F5",
    onSurface: "#1C1C1C",
    surfaceSecondary: "#FFFFFF",
    onSurfaceSecondary: "#2B2B2B",
    surfaceTertiary: "#EFEFEE",
    onSurfaceTertiary: "#4A4A4A",
    surfaceInverse: "#1C1C1C",
    onSurfaceInverse: "#F7F7F5",
    brand: "#7C8074",
    brandPrimary: "#1C1C1C",
    onBrandPrimary: "#FFFFFF",
    brandSecondary: "#E5E5E5",
    onBrandSecondary: "#1C1C1C",
    brandTertiary: "#EFEFEE",
    onBrandTertiary: "#1C1C1C",
    stateLeft: "#95A599",
    onStateLeft: "#142418",
    stateRight: "#C49382",
    onStateRight: "#36150B",
    stateBoth: "#A3A3A3",
    onStateBoth: "#1C1C1C",
    success: "#8F9E8B",
    onSuccess: "#FFFFFF",
    warning: "#C89E73",
    onWarning: "#FFFFFF",
    error: "#C07B75",
    onError: "#FFFFFF",
    border: "#E5E5E5",
    borderStrong: "#C4C4C4",
    divider: "#EBEBEB",
  },
  dark: {
    surface: "#121212",
    onSurface: "#E6E6E6",
    surfaceSecondary: "#1E1E1E",
    onSurfaceSecondary: "#D4D4D4",
    surfaceTertiary: "#2A2A2A",
    onSurfaceTertiary: "#A3A3A3",
    surfaceInverse: "#E6E6E6",
    onSurfaceInverse: "#121212",
    brand: "#7C8074",
    brandPrimary: "#E6E6E6",
    onBrandPrimary: "#121212",
    brandSecondary: "#2A2A2A",
    onBrandSecondary: "#E6E6E6",
    brandTertiary: "#333333",
    onBrandTertiary: "#E6E6E6",
    stateLeft: "#526658",
    onStateLeft: "#E6F0E8",
    stateRight: "#8A4D3E",
    onStateRight: "#FCE3DD",
    stateBoth: "#5C5C5C",
    onStateBoth: "#E6E6E6",
    success: "#5E705A",
    onSuccess: "#E6E6E6",
    warning: "#8A6642",
    onWarning: "#E6E6E6",
    error: "#874641",
    onError: "#E6E6E6",
    border: "#2A2A2A",
    borderStrong: "#4A4A4A",
    divider: "#242424",
  },
};

export type Palette = typeof palettes.light;

export const horizon: Record<"light" | "dark", Palette> = {
  dark: {
    ...palettes.dark,
    surface: "#101722", surfaceSecondary: "#192332", surfaceTertiary: "#243247",
    onSurface: "#F6EFE5", onSurfaceSecondary: "#DBDFE7", onSurfaceTertiary: "#ACB9CC",
    surfaceInverse: "#F6EFE5", onSurfaceInverse: "#101722",
    brand: "#E9C692", brandPrimary: "#E9C692", onBrandPrimary: "#231B16",
    brandSecondary: "#324059", brandTertiary: "#26354B",
    stateLeft: "#9BB9ED", stateRight: "#E9A16E", stateBoth: "#B5B1CB",
    onStateLeft: "#11213B", onStateRight: "#351D14", onStateBoth: "#231E37",
    border: "#334155", borderStrong: "#526580", divider: "#2D3A4D",
  },
  light: {
    ...palettes.light,
    surface: "#F6F2EB", surfaceSecondary: "#FFFCF7", surfaceTertiary: "#ECE7DF",
    onSurface: "#17263C", onSurfaceSecondary: "#324359", onSurfaceTertiary: "#556277",
    brand: "#895226", brandPrimary: "#213552", onBrandPrimary: "#FFF7E9",
    brandSecondary: "#E3DCD2", brandTertiary: "#ECE7DF",
    stateLeft: "#89AAD9", stateRight: "#E69863", stateBoth: "#B3ABC9",
    onStateLeft: "#11213B", onStateRight: "#351D14", onStateBoth: "#231E37",
    border: "#DBD5CC", borderStrong: "#A49C96", divider: "#E6DFD5",
  },
};

// App-wide palette for the "Instrument" skin: paper, ink, hairlines. States
// stay distinguishable in monochrome (left mid-grey, right near-black, both
// light grey). Fixed look — the dark-mode toggle has no effect on it.
export const instrumentPalette: Palette = {
  surface: "#FAFAF8",
  onSurface: "#111111",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#222220",
  surfaceTertiary: "#F0F0EC",
  onSurfaceTertiary: "#666666",
  surfaceInverse: "#111111",
  onSurfaceInverse: "#FAFAF8",
  brand: "#111111",
  brandPrimary: "#111111",
  onBrandPrimary: "#FAFAF8",
  brandSecondary: "#E8E8E4",
  onBrandSecondary: "#111111",
  brandTertiary: "#F0F0EC",
  onBrandTertiary: "#111111",
  stateLeft: "#9A9A94",
  onStateLeft: "#111111",
  stateRight: "#3A3A38",
  onStateRight: "#FAFAF8",
  stateBoth: "#C9C9C4",
  onStateBoth: "#111111",
  success: "#3E4E3E",
  onSuccess: "#FAFAF8",
  warning: "#8A6A2A",
  onWarning: "#FAFAF8",
  error: "#8A2F1E",
  onError: "#FAFAF8",
  border: "#111111",
  borderStrong: "#111111",
  divider: "#E0E0DC",
};

export const banners: Record<"light" | "dark", Palette> = {
  dark: {
    ...horizon.dark,
    surface: "#10132A", surfaceSecondary: "#1C203D", surfaceTertiary: "#292D51",
    border: "#494568", divider: "#353856", borderStrong: "#746E93",
    brand: "#F3CE88", brandPrimary: "#F3CE88", brandTertiary: "#363458",
    onSurface: "#FFF2D8", onSurfaceTertiary: "#C0BED8",
    stateLeft: "#91B6FF", stateRight: "#FC926C", stateBoth: "#D3AFEB",
  },
  light: {
    ...horizon.light,
    surface: "#F5F0EB", surfaceSecondary: "#FFFCF7", surfaceTertiary: "#EBE4EE",
    brand: "#86472F", brandPrimary: "#34345A", brandTertiary: "#E9DFED",
    onSurface: "#292346", onSurfaceTertiary: "#635770",
    stateLeft: "#87A9E8", stateRight: "#F59069", stateBoth: "#C9A6E2",
  },
};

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
  sm: 6,
  md: 12,
  lg: 20,
  pill: 999,
};

export const fonts = {
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  bold: "Geist-Bold",
};

export type NostrilState = "left" | "right" | "both";

export const STATE_META: Record<
  NostrilState,
  { label: string; sub: string; colorKey: "stateLeft" | "stateRight" | "stateBoth"; onColorKey: "onStateLeft" | "onStateRight" | "onStateBoth" }
> = {
  left: { label: "Left", sub: "Ida · Calming", colorKey: "stateLeft", onColorKey: "onStateLeft" },
  right: { label: "Right", sub: "Pingala · Active", colorKey: "stateRight", onColorKey: "onStateRight" },
  both: { label: "Both", sub: "Sushumna · Balanced", colorKey: "stateBoth", onColorKey: "onStateBoth" },
};

export const ALL_TAGS = [
  "Yoga",
  "Work",
  "Study",
  "Trading",
  "Social",
  "Exercise",
  "Sleep",
  "Food",
  "Stress",
];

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
