// Left-versus-right balance as one line: Left at one end, Right at the other,
// and a marker where your logs sit on average. "Both" counts as the middle,
// so it needs no corner of its own.
import React from "react";
import { Text, View } from "react-native";

import { EmptyNote, InsightCard } from "@/src/components/insights/Card";
import { useTheme } from "@/src/context/ThemeContext";
import { fonts } from "@/src/theme/theme";

interface BalanceLog {
  nostril_state: "left" | "right" | "both";
  blend?: number | null; // right-nostril %, when the log recorded one
}

export function balanceOf(logs: BalanceLog[]): { mean: number; left: number; both: number; right: number } | null {
  if (!logs.length) return null;
  let sum = 0;
  const n = { left: 0, both: 0, right: 0 };
  for (const l of logs) {
    n[l.nostril_state] += 1;
    sum += typeof l.blend === "number" ? l.blend : l.nostril_state === "left" ? 0 : l.nostril_state === "right" ? 100 : 50;
  }
  return { mean: sum / logs.length, left: n.left / logs.length, both: n.both / logs.length, right: n.right / logs.length };
}

export function BalanceLine({ logs }: { logs: BalanceLog[] }) {
  const { colors } = useTheme();
  const b = balanceOf(logs);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <InsightCard title="Balance of sides" testID="insights-balance-card">
      {!b ? (
        <EmptyNote text="Log a few times to see which side leads." />
      ) : (
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.onSurface }}>Left {pct(b.left)}</Text>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.onSurface }}>Right {pct(b.right)}</Text>
          </View>
          <View style={{ height: 26, justifyContent: "center" }}>
            <View style={{ flexDirection: "row", height: 8, borderRadius: 4, overflow: "hidden" }}>
              <View style={{ flex: 1, backgroundColor: colors.stateLeft }} />
              <View style={{ flex: 1, backgroundColor: colors.stateRight }} />
            </View>
            <View
              style={{
                position: "absolute",
                left: `${Math.min(98, Math.max(2, b.mean))}%`,
                marginLeft: -9,
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: colors.onSurface,
                borderWidth: 3,
                borderColor: colors.surfaceSecondary,
              }}
            />
          </View>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.onSurfaceTertiary, marginTop: 10 }}>
            {Math.abs(b.mean - 50) < 3
              ? "On average the two sides are even."
              : `On average you lean ${b.mean < 50 ? "left" : "right"} (${Math.round(Math.abs(b.mean - 50) * 2)}% off centre).`}
            {b.both > 0 ? ` Both open in ${pct(b.both)} of logs, counted as the middle.` : ""}
          </Text>
        </>
      )}
    </InsightCard>
  );
}
