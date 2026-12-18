import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { moonLitPath, moonPhaseFraction } from "@/src/lib/sky";
import { sunTimes } from "@/src/lib/sun";
import { fonts, spacing } from "@/src/theme/theme";
import { InsightCard } from "./Card";

const SYNODIC = 29.530588853;

export function phaseName(p: number): string {
  const names = [
    "New moon",
    "Waxing crescent",
    "First quarter",
    "Waxing gibbous",
    "Full moon",
    "Waning gibbous",
    "Last quarter",
    "Waning crescent",
  ];
  return names[Math.floor(((p * 8 + 0.5) % 8 + 8) % 8)];
}

const illumination = (p: number) => (1 - Math.cos(2 * Math.PI * p)) / 2;

function Moon({ size, phase }: { size: number; phase: number }) {
  const r = size / 2 - 1.5;
  const c = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={c} cy={c} r={r} fill="#2A2D3A" stroke="#8A8FA3" strokeWidth={1} />
      {illumination(phase) > 0.02 && <Path d={moonLitPath(c, c, r, phase)} fill="#F1ECD8" />}
    </Svg>
  );
}

const fmtDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const fmtTime = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export function LunarPanel({ lat, lon, now }: { lat?: number; lon?: number; now?: Date }) {
  const { colors } = useTheme();
  const today = now ?? new Date();
  const noon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const p = moonPhaseFraction(today);
  const daysToFull = ((0.5 - p + 1) % 1) * SYNODIC;
  const daysToNew = (p === 0 ? 1 : (1 - p)) * SYNODIC;
  const dayMs = 86400000;
  const fullDate = new Date(today.getTime() + daysToFull * dayMs);
  const newDate = new Date(today.getTime() + daysToNew * dayMs);
  const next7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(noon.getTime() + (i + 1) * dayMs);
    return { d, p: moonPhaseFraction(d) };
  });
  const sun = lat != null && lon != null ? sunTimes(today, lat, lon) : null;

  return (
    <InsightCard
      testID="insights-lunar-panel"
      title="Moon"
      caption="Moon phases are calculated on your device from the date. The moon is shown as seen from the northern hemisphere."
    >
      <View style={styles.top}>
        <Moon size={84} phase={p} />
        <View style={styles.topText}>
          <Text style={[styles.phase, { color: colors.onSurface }]}>{phaseName(p)}</Text>
          <Text style={[styles.line, { color: colors.onSurfaceTertiary }]}>
            {Math.round(illumination(p) * 100)}% lit
          </Text>
          <Text style={[styles.line, { color: colors.onSurfaceTertiary }]}>
            Full moon in {Math.round(daysToFull)} d ({fmtDate(fullDate)})
          </Text>
          <Text style={[styles.line, { color: colors.onSurfaceTertiary }]}>
            New moon in {Math.round(daysToNew)} d ({fmtDate(newDate)})
          </Text>
        </View>
      </View>

      <View style={styles.week}>
        {next7.map(({ d, p: ph }) => (
          <View key={d.getTime()} style={styles.weekCell}>
            <Moon size={30} phase={ph} />
            <Text style={[styles.weekLabel, { color: colors.onSurfaceTertiary }]}>
              {d.toLocaleDateString(undefined, { weekday: "short" })}
            </Text>
          </View>
        ))}
      </View>

      {sun && (
        <View style={[styles.sun, { borderTopColor: colors.divider }]}>
          {sun.sunrise && sun.sunset ? (
            <>
              <Text style={[styles.line, { color: colors.onSurface }]}>
                Sunrise {fmtTime(sun.sunrise)}  ·  Sunset {fmtTime(sun.sunset)}
              </Text>
              <Text style={[styles.line, { color: colors.onSurfaceTertiary }]}>
                Day length {Math.floor(sun.dayLengthMin / 60)} h {Math.round(sun.dayLengthMin % 60)} min
              </Text>
            </>
          ) : (
            <Text style={[styles.line, { color: colors.onSurface }]}>
              {sun.polar === "day" ? "The sun does not set today." : "The sun does not rise today."}
            </Text>
          )}
        </View>
      )}
    </InsightCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  topText: { flex: 1 },
  phase: { fontFamily: fonts.display, fontSize: 18, marginBottom: 2 },
  line: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  week: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.lg },
  weekCell: { alignItems: "center", flex: 1 },
  weekLabel: { fontFamily: fonts.medium, fontSize: 11, marginTop: 4 },
  sun: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: spacing.lg, paddingTop: spacing.md },
});
