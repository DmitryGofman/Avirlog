// The sheet behind the small moon and sun readouts on the Log screen: the
// readout enlarged, and a few calm lines on why each matters in Swara Yoga.
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { MoonGlyph, phaseName } from "@/src/components/SkyLine";
import { Sheet } from "@/src/components/Sheet";
import { useTheme } from "@/src/context/ThemeContext";
import { clockLabel, LocalMoon, LocalSun } from "@/src/lib/place";
import { fonts, radius, spacing } from "@/src/theme/theme";

export type SkyInfoKind = "moon" | "sun";

interface Props {
  kind: SkyInfoKind | null;
  onClose: () => void;
  phase: number;
  moon: LocalMoon | null;
  sun: LocalSun;
}

const time = (m: number | null) => (m === null ? "–" : clockLabel(m));

const MOON_TEXT = [
  "In Swara Yoga the left nostril, Ida, is the lunar channel: cooling, inward, restful.",
  "The tradition ties which nostril should lead at sunrise to the lunar day. In the bright fortnight (waxing moon) the left leads for the first three days, then they alternate every three days. In the dark fortnight the right leads first.",
  "This is a traditional teaching, not established science. The readout is here so you can compare your own logs with the moon.",
];

const SUN_TEXT = [
  "The right nostril, Pingala, is the solar channel: warming, active, outward.",
  "Sunrise is the reference moment in the tradition: the nostril open at sunrise is said to set the tone of the day, and the two sides are said to trade places roughly every hour after that. Research on the nasal cycle finds it varies a lot, often 1 to 4 hours.",
  "Sun and moon are the two poles the practice watches: day and activity on the right, night and rest on the left. The times are approximate, worked out from your time zone's city.",
];

export function SkyInfoSheet({ kind, onClose, phase, moon, sun }: Props) {
  const { colors } = useTheme();
  const isMoon = kind === "moon";
  const paragraphs = isMoon ? MOON_TEXT : SUN_TEXT;
  const illumination = Math.round(((1 - Math.cos(2 * Math.PI * phase)) / 2) * 100);

  return (
    <Sheet visible={kind !== null} onClose={onClose} title={isMoon ? "Moon" : "Sun"}>
      <ScrollView testID="sky-info-sheet" showsVerticalScrollIndicator={false}>
        <View style={[styles.readout, { backgroundColor: colors.surfaceTertiary }]}>
          {isMoon ? (
            <>
              <MoonGlyph size={56} phase={phase} />
              <View style={styles.readoutText}>
                <Text style={[styles.big, { color: colors.onSurface }]}>{phaseName(phase)}</Text>
                <Text style={[styles.small, { color: colors.onSurfaceSecondary }]}>
                  {illumination}% lit
                </Text>
                <Text style={[styles.small, { color: colors.onSurfaceSecondary }]}>
                  Moonrise {time(moon?.riseMin ?? null)}  ·  Moonset {time(moon?.setMin ?? null)}
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.readoutText}>
              <Text style={[styles.big, { color: colors.onSurface }]}>
                Sunrise {clockLabel(sun.sunriseMin)}
              </Text>
              <Text style={[styles.big, { color: colors.onSurface }]}>
                Sunset {clockLabel(sun.sunsetMin)}
              </Text>
            </View>
          )}
        </View>
        {paragraphs.map((p) => (
          <Text key={p} style={[styles.body, { color: colors.onSurfaceSecondary }]}>
            {p}
          </Text>
        ))}
        <Pressable
          testID="sky-info-close"
          accessibilityRole="button"
          onPress={onClose}
          style={[styles.close, { backgroundColor: colors.surfaceTertiary }]}
        >
          <Text style={[styles.closeText, { color: colors.onSurface }]}>Close</Text>
        </Pressable>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  readout: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  readoutText: { flexShrink: 1, gap: spacing.xs },
  big: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, fontVariant: ["tabular-nums"] },
  small: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, fontVariant: ["tabular-nums"] },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, marginBottom: spacing.md },
  close: {
    alignItems: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    marginTop: spacing.sm,
  },
  closeText: { fontFamily: fonts.semibold, fontSize: 16 },
});
