// The pictures on the Settings pages: the skin in use, the swatches to choose
// from, and the day that the reminder settings add up to.
import { Ionicons } from "@expo/vector-icons";
import React, { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { useSkyPalette } from "@/src/components/LivingSky";
import { FlagsArt, SplitArt } from "@/src/components/SkinArt";
import { useTheme } from "@/src/context/ThemeContext";
import { asleepAt, asleepSpans, DayPlan } from "@/src/lib/reminderDay";
import type { Skin } from "@/src/lib/skins";
import { fonts } from "@/src/theme/theme";

/** A skin on its own ground: the valley behind the flags, the two fields for Split. */
export function SkinPicture({ skin, width, height, radius = 0 }: { skin: Skin; width: number; height: number; radius?: number }) {
  const { look, cloth } = useTheme();
  const sky = useSkyPalette();
  return (
    <View style={{ width, height, borderRadius: radius, overflow: "hidden" }}>
      {skin === "split" ? (
        <SplitArt width={width} height={height} look={look} round={radius} />
      ) : (
        <>
          <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="settings-sky" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={sky.sky1} />
                <Stop offset="1" stopColor={sky.sky2} />
              </LinearGradient>
            </Defs>
            <Rect width={100} height={100} fill="url(#settings-sky)" />
            <Path d="M0 62L16 46 30 58 48 38 66 56 82 42 100 55V100H0Z" fill={sky.far} />
            <Path d="M0 80L22 66 44 78 70 64 100 77V100H0Z" fill={sky.near} />
          </Svg>
          <View style={{ paddingTop: (height - Math.min(148, height * 0.8)) * 0.4 }}>
            <FlagsArt height={Math.min(148, height * 0.8)} look={look} cloth={cloth} />
          </View>
        </>
      )}
    </View>
  );
}

/** One picture to choose, with its name under it or on it. */
export function PictureChoice({
  label,
  on,
  onPress,
  testID,
  children,
  round = 14,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID: string;
  children: ReactNode;
  round?: number;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flex: 1, alignItems: "center", gap: 6 }}
    >
      <View pointerEvents="none" style={{ padding: 3, borderWidth: 2, borderRadius: round + 5, borderColor: on ? colors.onSurface : "transparent" }}>
        {children}
      </View>
      <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 14, color: colors.onSurface }}>{label}</Text>
    </Pressable>
  );
}

/** A colour theme as a disc: its colours, in a ring of the paper behind them. */
export function ThemeSwatch({
  name,
  stripes,
  paper,
  on,
  onPress,
  testID,
  own = false,
}: {
  /** The one you mix yourself: marked with a brush. */
  own?: boolean;
  name: string;
  stripes: string[];
  paper: string;
  on: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={name}
      onPress={onPress}
      style={[styles.swatch, { borderColor: on ? colors.onSurface : "transparent" }]}
    >
      <View style={[styles.disc, { backgroundColor: paper, borderColor: colors.border }]}>
        <View style={styles.stripes}>
          {stripes.map((c, i) => (
            <View key={i} style={{ flex: stripes.length === 3 && i === 1 ? 0.5 : 1, backgroundColor: c }} />
          ))}
        </View>
        {own ? (
          <View style={styles.brush}>
            <Ionicons name="brush" size={12} color="#1D2733" />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The day from midnight to midnight: a mark for each reminder, none asleep. */
export function DayStrip({ plan }: { plan: DayPlan }) {
  const { colors } = useTheme();
  // Closer than this, the marks would run together.
  const step = Math.max(15, plan.intervalSeconds / 60);
  const from = plan.quiet && plan.start !== plan.end ? plan.end : 0;
  let marks = "";
  for (let m = 0; m < 1440; m += step) {
    const at = (from + m) % 1440;
    if (!asleepAt(at, plan)) marks += `M${((at / 1440) * 300).toFixed(1)} 9v10`;
  }
  const hour = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  // Midday gives way when the pause starts or ends near it.
  const ends = plan.quiet && plan.start !== plan.end ? [plan.end, plan.start] : [];
  const labels = [720, ...ends].filter((m, i) => i > 0 || !ends.some((e) => Math.abs(e - 720) < 150));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ gap: 4 }}>
      <View style={{ height: 28, borderRadius: 8, overflow: "hidden", backgroundColor: colors.surface }}>
        <Svg width="100%" height={28} viewBox="0 0 300 28" preserveAspectRatio="none">
          {asleepSpans(plan).map(([a, b]) => (
            <Rect key={a} x={(a / 1440) * 300} width={((b - a) / 1440) * 300} height={28} fill={colors.onSurfaceTertiary} opacity={0.35} />
          ))}
          {marks ? <Path d={marks} stroke={colors.stateLeft} strokeWidth={1.4} /> : null}
        </Svg>
      </View>
      <View style={{ height: 17 }}>
        {labels
          .filter((m) => m > 0)
          .map((m) => (
            <Text key={m} style={[styles.hour, { left: `${(m / 1440) * 100}%`, color: colors.onSurfaceTertiary }]}>
              {hour(m)}
            </Text>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  swatch: { width: 50, height: 50, borderRadius: 25, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  disc: { width: 42, height: 42, borderRadius: 21, borderWidth: StyleSheet.hairlineWidth, padding: 5 },
  stripes: { flex: 1, borderRadius: 16, overflow: "hidden", flexDirection: "row" },
  brush: { position: "absolute", right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  hour: { position: "absolute", width: 50, marginLeft: -25, textAlign: "center", fontFamily: fonts.regular, fontSize: 12 },
});
