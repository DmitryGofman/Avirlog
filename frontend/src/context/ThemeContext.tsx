import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { buildCustomPalette, customDark } from "@/src/lib/customTheme";
import { useCustomTheme } from "@/src/lib/customThemeStore";
import { papers, paperNames, PaperName, Palette } from "@/src/theme/theme";
import { setWatchTheme } from "@/src/lib/watchBridge";
import { setWidgetPaper } from "@/src/lib/widgetBridge";
import { storage } from "@/src/utils/storage";

// A built-in paper, or the user's own "Custom" colours.
export type ThemeName = PaperName | "Custom";
export interface BannerColors {
  left: string;
  both: string;
  right: string;
}
const key = "avirlog_paper";
// How the Log screen draws its three choices: the Prism lenses, or the Living
// Banners valley with its cloth flags.
export type LogStyle = "prism" | "banners";
const styleKey = "avirlog_log_style";
const ThemeContext = createContext<{
  colors: Palette;
  mode: "light" | "dark";
  // The built-in paper behind the scene tints; "Prism" while Custom is chosen.
  paperName: PaperName;
  // What is actually selected, including "Custom".
  themeName: ThemeName;
  setPaper: (value: ThemeName) => void;
  // Cloth colours for the banner flags; null unless Custom is selected.
  bannerColors: BannerColors | null;
  logStyle: LogStyle;
  setLogStyle: (value: LogStyle) => void;
} | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, select] = useState<ThemeName>("Prism");
  const custom = useCustomTheme();
  const [logStyle, selectStyle] = useState<LogStyle>("prism");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    storage
      .getItem<string>(key, "")
      .then((saved) => {
        const match = paperNames.find((name) => name === saved);
        if (match) select(match);
        else if (saved === "Custom") select("Custom");
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
    storage.getItem<string>(styleKey, "").then((saved) => {
      if (saved === "banners") selectStyle("banners");
    });
  }, []);
  const setLogStyle = useCallback((value: LogStyle) => {
    selectStyle(value);
    void storage.setItem(styleKey, value);
  }, []);
  const setPaper = useCallback((name: ThemeName) => {
    select(name);
    void storage.setItem(key, name);
  }, []);
  const isCustom = themeName === "Custom";
  const paperName: PaperName = isCustom ? "Prism" : themeName;
  const colors = useMemo(() => (isCustom ? buildCustomPalette(custom) : papers[paperName]), [isCustom, custom, paperName]);
  // The home-screen widget and Live Activity take the same paper (Prism while
  // Custom is chosen). Wait for the saved choice, so the widget is not
  // repainted in the default first. The widget never swaps to Midnight by
  // itself: the app has no such switch.
  useEffect(() => {
    if (loaded) setWidgetPaper(paperName, false);
  }, [paperName, loaded]);
  // The watch shows the lenses in the same colours.
  useEffect(() => {
    setWatchTheme({ left: colors.stateLeft, both: colors.stateBoth, right: colors.stateRight });
  }, [colors]);
  const bannerColors = useMemo<BannerColors | null>(
    () => (isCustom ? { left: custom.flagLeft, both: custom.flagBoth, right: custom.flagRight } : null),
    [isCustom, custom],
  );
  return (
    <ThemeContext.Provider
      value={{
        colors,
        mode: isCustom ? (customDark(custom) ? "dark" : "light") : paperName === "Midnight" || paperName === "Prism" ? "dark" : "light",
        paperName,
        themeName,
        setPaper,
        bannerColors,
        logStyle,
        setLogStyle,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme requires ThemeProvider");
  return theme;
}
