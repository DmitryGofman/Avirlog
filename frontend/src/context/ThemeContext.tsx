import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { papers, paperNames, PaperName, Palette } from "@/src/theme/theme";
import { storage } from "@/src/utils/storage";

const key = "avirlog_paper";
const ThemeContext = createContext<{
  colors: Palette;
  mode: "light" | "dark";
  paperName: PaperName;
  setPaper: (value: PaperName) => void;
} | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [paperName, select] = useState<PaperName>("Prism");
  useEffect(() => {
    storage.getItem<string>(key, "").then((saved) => {
      const match = paperNames.find((name) => name === saved);
      if (match) select(match);
    });
  }, []);
  const setPaper = useCallback((name: PaperName) => {
    select(name);
    void storage.setItem(key, name);
  }, []);
  return (
    <ThemeContext.Provider
      value={{
        colors: papers[paperName],
        mode: paperName === "Midnight" ? "dark" : "light",
        paperName,
        setPaper,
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
