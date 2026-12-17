import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { DEFAULT_SKIN, SkinId } from "@/src/lib/config";
import { LOCAL_SETTINGS_KEY } from "@/src/lib/localStore";
import { setWidgetSkin } from "@/src/lib/widgetBridge";
import { storage } from "@/src/utils/storage";
import { banners, horizon, instrumentPalette, Palette, palettes } from "@/src/theme/theme";

type Mode = "light" | "dark";

interface ThemeContextType {
  mode: Mode;
  colors: Palette;
  setMode: (m: Mode) => void;
  toggle: () => void;
  // The active skin restyles the whole app (palette + tab bar + Log screen).
  // Persistence lives with the rest of the settings; this is the live value.
  skin: SkinId;
  setSkin: (s: SkinId) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_KEY = "avirlog_theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>("dark");
  const [skin, setSkin] = useState<SkinId>(DEFAULT_SKIN);
  const [skinLoaded, setSkinLoaded] = useState(false);

  useEffect(() => {
    storage.getItem<Mode>(THEME_KEY, "dark").then((v) => {
      if (v === "light" || v === "dark") setModeState(v);
    });
    // Initial skin comes straight from the persisted local settings blob so
    // the very first frame renders in the right style.
    storage
      .getItem<string>(LOCAL_SETTINGS_KEY, "")
      .then((raw) => {
        if (!raw) return;
        const s = (JSON.parse(raw) as { skin?: SkinId }).skin;
        if (s) setSkin(s);
      })
      .catch(() => {})
      .finally(() => setSkinLoaded(true));
  }, []);

  // Keep the home-screen widget in the same colours as the app.
  // Wait for the saved skin, so the widget is not repainted in the default first.
  useEffect(() => {
    if (skinLoaded) setWidgetSkin(skin);
  }, [skin, skinLoaded]);

  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    storage.setItem(THEME_KEY, m);
  }, []);

  const toggle = useCallback(
    () => setMode(mode === "light" ? "dark" : "light"),
    [mode, setMode],
  );

  // Instrument is a fixed paper-and-ink look, independent of light/dark mode.
  const colors = skin === "instrument" ? instrumentPalette
    : skin === "banners" ? banners[mode]
    : skin === "horizon" ? horizon[mode] : palettes[mode];

  // A fresh object literal here re-rendered every consumer in the app on each
  // provider render, whether or not the theme actually changed.
  const value = useMemo(
    () => ({ mode, colors, setMode, toggle, skin, setSkin }),
    [mode, colors, setMode, toggle, skin],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextType {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
