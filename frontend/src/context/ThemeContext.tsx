import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import { papers, paperNames, PaperName, Palette } from "@/src/theme/theme";
import { setWidgetPaper } from "@/src/lib/widgetBridge";
import { storage } from "@/src/utils/storage";

const key = "avirlog_paper";
// On by default: while the iPhone is in dark mode, the journal uses Midnight,
// so logging at night does not glare.
const darkKey = "avirlog_paper_dark";
export const DEFAULT_PAPER: PaperName = "Newsprint";

const ThemeContext = createContext<{
  colors: Palette;
  mode: "light" | "dark";
  /** The paper chosen in Settings. */
  paperName: PaperName;
  setPaper: (value: PaperName) => void;
  /** Use Midnight while the system is in dark mode. */
  midnightInDark: boolean;
  setMidnightInDark: (value: boolean) => void;
} | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [paperName, select] = useState<PaperName>(DEFAULT_PAPER);
  const [midnightInDark, setDark] = useState(true);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    Promise.all([
      storage.getItem<string>(key, "").then((saved) => {
        const match = paperNames.find((name) => name === saved);
        if (match) select(match);
      }),
      storage.getItem<boolean>(darkKey, true).then((v) => setDark(v !== false)),
    ])
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);
  // The home-screen widget and Live Activity take the same paper, and follow
  // dark mode the same way. Wait for the saved choice, so the widget is not
  // repainted in the default first.
  useEffect(() => {
    if (loaded) setWidgetPaper(paperName, midnightInDark);
  }, [paperName, midnightInDark, loaded]);
  const setPaper = useCallback((name: PaperName) => {
    select(name);
    void storage.setItem(key, name);
  }, []);
  const setMidnightInDark = useCallback((value: boolean) => {
    setDark(value);
    void storage.setItem(darkKey, value);
  }, []);
  const shown: PaperName = midnightInDark && system === "dark" ? "Midnight" : paperName;
  return (
    <ThemeContext.Provider
      value={{
        colors: papers[shown],
        mode: shown === "Midnight" ? "dark" : "light",
        paperName,
        setPaper,
        midnightInDark,
        setMidnightInDark,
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
