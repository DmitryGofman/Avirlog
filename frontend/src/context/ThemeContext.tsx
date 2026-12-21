import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { buildCustomPalette, customDark } from "@/src/lib/customTheme";
import { useCustomTheme } from "@/src/lib/customThemeStore";
import { papers, paperNames, PaperName, Palette } from "@/src/theme/theme";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
import { customSky, SKY_TINTS } from "@/src/lib/sky";
import { ClothKind, Look, lookFor, parseSkin, Skin } from "@/src/lib/skins";
import { setWatchLook } from "@/src/lib/watchBridge";
import { setWidgetExtras, setWidgetLook } from "@/src/lib/widgetBridge";
import { storage } from "@/src/utils/storage";

// A built-in paper, or the user's own "Custom" colours.
export type ThemeName = PaperName | "Custom";
const key = "avirlog_paper";
const styleKey = "avirlog_log_style";
const ThemeContext = createContext<{
  colors: Palette;
  mode: "light" | "dark";
  // The built-in paper behind the scene tints; "Prism" while Custom is chosen.
  paperName: PaperName;
  // What is actually selected, including "Custom".
  themeName: ThemeName;
  setPaper: (value: ThemeName) => void;
  // Which skin the Log screen, the widgets and the watch wear.
  skin: Skin;
  setSkin: (value: Skin) => void;
  // What the flags are made of (Flags skin).
  cloth: ClothKind;
  // Both skins' colours under the chosen theme.
  look: Look;
} | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeName, select] = useState<ThemeName>("Prism");
  const custom = useCustomTheme();
  const [skin, selectSkin] = useState<Skin>("banners");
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
      selectSkin(parseSkin(saved));
    });
  }, []);
  const setSkin = useCallback((value: Skin) => {
    selectSkin(value);
    void storage.setItem(styleKey, value);
  }, []);
  const setPaper = useCallback((name: ThemeName) => {
    select(name);
    void storage.setItem(key, name);
  }, []);
  const isCustom = themeName === "Custom";
  const paperName: PaperName = isCustom ? "Prism" : themeName;
  const colors = useMemo(() => (isCustom ? buildCustomPalette(custom) : papers[paperName]), [isCustom, custom, paperName]);
  const { flag_cloth: cloth, banner_theme_tint: tinted, home_moon, home_sun, suggest_activity } = useDevicePrefs();
  const look = useMemo(() => lookFor(themeName, cloth, custom), [themeName, cloth, custom]);
  // The widgets, the Live Activity and the watch wear the same skin. Wait for
  // the saved choices, so nothing is repainted in the defaults first.
  useEffect(() => {
    if (!loaded) return;
    const tint = tinted ? (isCustom ? customSky(custom.sky) : SKY_TINTS[paperName]) : SKY_TINTS.Prism;
    setWidgetLook({ skin, cloth, look, tint });
    setWatchLook({ skin, cloth, look });
  }, [paperName, isCustom, custom.sky, loaded, skin, cloth, look, tinted]);
  useEffect(() => {
    if (loaded) setWidgetExtras({ moon: home_moon, sun: home_sun, tips: suggest_activity });
  }, [loaded, home_moon, home_sun, suggest_activity]);
  return (
    <ThemeContext.Provider
      value={{
        colors,
        mode: isCustom ? (customDark(custom) ? "dark" : "light") : paperName === "Midnight" || paperName === "Prism" ? "dark" : "light",
        paperName,
        themeName,
        setPaper,
        skin,
        setSkin,
        cloth,
        look,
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
