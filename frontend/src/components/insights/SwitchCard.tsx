import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { formatDuration, switchStats, type StatLog } from "@/src/lib/insightsStats";
import { fonts, radius, spacing } from "@/src/theme/theme";

// Headline card: how long the dominant nostril usually lasts before it
// changes. Recomputed from `logs` on every render, so it follows each refresh.
export function SwitchCard({ logs, periodLabel, retaps = 0 }: { logs: StatLog[]; periodLabel: string; retaps?: number }) {
  const { colors } = useTheme();
  const router = useRouter();
  const s = switchStats(logs);
  const has = s.avgMs != null && s.medianMs != null;
  const unc = s.uncertaintyMs != null ? Math.max(1, Math.round(s.uncertaintyMs / 60000)) : null;

  return (
    <View
      testID="insights-switch-card"
      style={[styles.card, { backgroundColor: colors.surfaceTertiary, borderColor: colors.borderStrong }]}
    >
      <Text style={[styles.kicker, { color: colors.onSurfaceTertiary }]}>
        Average time between switches
      </Text>
      {has ? (
        <>
          <Text style={[styles.value, { color: colors.onSurface }]} accessibilityRole="header">
            {formatDuration(s.avgMs as number)}
          </Text>
          <View style={styles.row}>
            <View style={styles.stat}>
              <Text style={[styles.statValue, { color: colors.onSurface }]}>
                {formatDuration(s.medianMs as number)}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSurfaceTertiary }]}>median</Text>
            </View>
            <View style={[styles.sep, { backgroundColor: colors.divider }]} />
            <View style={styles.stat}>
              <Text style={[styles.statValue, { color: colors.onSurface }]}>{s.switches}</Text>
              <Text style={[styles.statLabel, { color: colors.onSurfaceTertiary }]}>
                switches, {periodLabel}
              </Text>
            </View>
          </View>
          {unc != null && (
            <Text style={[styles.caveat, { color: colors.onSurfaceTertiary }]}>
              Timed to within about {unc} min, because a switch is only seen when you log. Time
              across gaps longer than 6 hours is not counted.
            </Text>
          )}
        </>
      ) : (
        <>
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>Not enough switches yet</Text>
          <Text style={[styles.caveat, { color: colors.onSurfaceTertiary }]}>
            Log a few times a day and this will show how long one side usually stays open before it
            changes. It needs at least two switches within a day of logging.
          </Text>
        </>
      )}
      {retaps > 0 && (
        <Text testID="insights-retaps" style={[styles.caveat, { color: colors.onSurface }]}>
          {retaps} quick {retaps === 1 ? "re-tap" : "re-taps"} left out. When you tap again within a
          minute, only the last tap counts.
        </Text>
      )}
      <Pressable
        testID="insights-cycle-link"
        accessibilityRole="button"
        onPress={() => router.push("/cycle")}
        style={({ pressed }) => [styles.link, { borderColor: colors.divider, opacity: pressed ? 0.6 : 1 }]}
      >
        <Text style={[styles.linkText, { color: colors.onSurface }]}>How to find your true cycle</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.onSurface} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.md },
  kicker: { fontFamily: fonts.medium, fontSize: 13 },
  value: { fontFamily: fonts.bold, fontSize: 52, lineHeight: 58, letterSpacing: -1.6, marginTop: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", marginTop: spacing.md },
  stat: { flex: 1 },
  sep: { width: 1, alignSelf: "stretch", marginHorizontal: spacing.md },
  statValue: { fontFamily: fonts.semibold, fontSize: 18 },
  statLabel: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  caveat: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, marginTop: spacing.md },
  link: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, borderTopWidth: 1, marginTop: spacing.md, marginBottom: -spacing.sm },
  linkText: { fontFamily: fonts.semibold, fontSize: 15 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 18, marginTop: spacing.sm },
});
