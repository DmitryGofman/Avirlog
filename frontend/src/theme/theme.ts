export const journalTitle = { fontFamily: "Inter-Black", letterSpacing: -1.4 };

function paper(
  surface: string,
  ink: string,
  tint: string,
  muted: string,
  left: string,
  both: string,
  right: string,
  dark = false,
) {
  const label = dark ? surface : "#FFFBD1";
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
    onStateLeft: label,
    onStateBoth: label,
    onStateRight: label,
    border: ink,
    borderStrong: ink,
    divider: ink + "55",
    success: ink,
    onSuccess: surface,
    warning: ink,
    onWarning: surface,
    error: dark ? "#FF9988" : "#A61923",
    onError: dark ? surface : "#FFFFFF",
  };
}

export type Palette = ReturnType<typeof paper>;
// Newsprint is the default: calm enough for a breath practice, logged many
// times a day. Prism is the bold option. Settings lists them in this order.
export const papers = {
  Newsprint: paper("#F7F5EF", "#141411", "#E7E4DC", "#53524F", "#213B61", "#595663", "#AB382A"),
  Prism: paper("#FFF8B9", "#080804", "#F2EBA6", "#49462F", "#1010F6", "#9100EB", "#ED1015"),
  Grove: paper("#E7F5D7", "#0E261E", "#D1E7BE", "#405744", "#00654D", "#295D7E", "#9B412A"),
  Blush: paper("#FFE5E5", "#351427", "#F4CDCF", "#684051", "#582BB2", "#A31968", "#D0321C"),
  Midnight: paper("#111329", "#FFF6DE", "#272A44", "#C2C7DC", "#7DAAFF", "#CA96FF", "#FF796B", true),
};
export type PaperName = keyof typeof papers;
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
  sm: 2,
  md: 2,
  lg: 4,
  pill: 4,
};

export const fonts = {
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  bold: "Geist-Bold",
  display: "Inter-Black",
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
