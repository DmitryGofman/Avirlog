// What a day came to: how many logs, the share of time on each side, the average
// scores and the tag used most. History shows it for today and for any other day.
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { todayStr } from "@/src/lib/api";
import { timeOnEachSide } from "@/src/lib/insightsStats";
import { BreathLog, fonts, NostrilState, radius, spacing, STATE_META } from "@/src/theme/theme";

function avg(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v != null);
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

/** `logs` are the day's settled logs, at least one. */
export function DaySummary({ date, logs }: { date: string; logs: BreathLog[] }) {
  const { colors } = useTheme();
  const today = todayStr();
  const total = logs.length;
  // Weighted by time in each state, not by the number of logs: a side that led
  // for two hours counts as two hours even if it was logged once.
  const counts = timeOnEachSide(logs, date, today, Date.now());
  const totalTime = counts.left + counts.right + counts.both;
  const pct = (n: number) => (totalTime > 0 ? Math.round((n / totalTime) * 100) : 0);
  // Advanced logging records a right-nostril % on each log; summarise those
  // separately so the precision you logged with is actually visible.
  const blendLogs = logs.filter((l) => l.blend != null);
  const avgRight = blendLogs.length
    ? Math.round(blendLogs.reduce((sum, l) => sum + (l.blend as number), 0) / blendLogs.length)
    : null;
  const mostRight = blendLogs.length ? Math.max(...blendLogs.map((l) => l.blend as number)) : null;
  const mostLeft = blendLogs.length ? 100 - Math.min(...blendLogs.map((l) => l.blend as number)) : null;

  const avgMood = avg(logs.map((l) => l.mood_score));
  const avgEnergy = avg(logs.map((l) => l.energy_score));
  const avgFocus = avg(logs.map((l) => l.focus_score));

  const tagCounts: Record<string, number> = {};
  logs.forEach((l) => l.tags.forEach((t) => (tagCounts[t] = (tagCounts[t] ?? 0) + 1)));
  const topTag = Object.entries(tagCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return (
    <>
      <View
        testID="day-summary-card"
        style={[styles.card,  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
      >
        <View style={styles.summaryTop}>
          <Text style={[styles.summaryCount,  { color: colors.onSurface }]}>{total}</Text>
          <Text style={[styles.summaryCountLabel, { color: colors.onSurfaceTertiary }]}>
            {total === 1 ? "log" : "logs"}{date === today ? " today" : ""}
          </Text>
        </View>
        <View style={[styles.distBar]}>
          {(Object.keys(STATE_META) as NostrilState[]).map((s) =>
            counts[s] > 0 ? (
              <View
                key={s}
                style={{
                  flex: counts[s],
                  backgroundColor: colors[STATE_META[s].colorKey],
                }}
              />
            ) : null,
          )}
        </View>
        <View style={styles.legendRow}>
          {(Object.keys(STATE_META) as NostrilState[]).map((s) => (
            <View key={s} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors[STATE_META[s].colorKey] }]} />
              <Text style={[styles.legendText,  { color: colors.onSurfaceTertiary }]}>
                {STATE_META[s].label} {pct(counts[s])}%
              </Text>
            </View>
          ))}
        </View>
        <Text style={[styles.distCaption, { color: colors.onSurfaceTertiary }]}>
          Share of time on each side. Each log holds until the next.
        </Text>

        {avgRight != null && (
          <View style={[styles.blendBox, { borderTopColor: colors.divider }]}>
            <Text style={[styles.blendTitle, { color: colors.onSurfaceTertiary }]}>
              BLEND · {blendLogs.length} logged with percentages
            </Text>
            <View style={styles.blendRow}>
              <View style={styles.blendCell}>
                <Text style={[styles.blendValue, { color: colors.stateLeft }]}>{100 - avgRight}%</Text>
                <Text style={[styles.blendLabel, { color: colors.onSurfaceTertiary }]}>avg left</Text>
              </View>
              <View style={styles.blendCell}>
                <Text style={[styles.blendValue, { color: colors.stateRight }]}>{avgRight}%</Text>
                <Text style={[styles.blendLabel, { color: colors.onSurfaceTertiary }]}>avg right</Text>
              </View>
              <View style={styles.blendCell}>
                <Text style={[styles.blendValue, { color: colors.onSurface }]}>
                  {mostLeft}/{mostRight}
                </Text>
                <Text style={[styles.blendLabel, { color: colors.onSurfaceTertiary }]}>most L / most R</Text>
              </View>
            </View>
          </View>
        )}
      </View>

      <View style={styles.statRow}>
        {[
          { label: "Mood", value: avgMood },
          { label: "Energy", value: avgEnergy },
          { label: "Focus", value: avgFocus },
        ].map((s) => (
          <View
            key={s.label}
            style={[styles.statCard,  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
          >
            <Text style={[styles.statValue,  { color: s.value != null ? colors.onSurface : colors.onSurfaceTertiary }]}>
              {s.value ?? "—"}
            </Text>
            <Text style={[styles.statLabel, { color: colors.onSurfaceTertiary }]}>
              Avg {s.label}
            </Text>
          </View>
        ))}
      </View>

      {topTag && (
        <View style={[styles.topTagRow,  { backgroundColor: colors.surfaceTertiary }]}>
          <Text style={[styles.topTagText, { color: colors.onSurfaceTertiary }]}>
            Most common tag · {topTag}
          </Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  summaryTop: { flexDirection: "row", alignItems: "baseline", gap: spacing.sm },
  summaryCount: { fontFamily: fonts.display, fontSize: 34, letterSpacing: -1 },
  summaryCountLabel: { fontFamily: fonts.regular, fontSize: 14 },
  distBar: {
    flexDirection: "row",
    height: 10,
    borderRadius: radius.pill,
    overflow: "hidden",
    marginTop: spacing.md,
  },
  legendRow: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: fonts.medium, fontSize: 12 },
  distCaption: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, marginTop: spacing.sm },
  blendBox: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1 },
  blendTitle: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 1 },
  blendRow: { flexDirection: "row", marginTop: spacing.sm },
  blendCell: { flex: 1 },
  blendValue: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: -0.5 },
  blendLabel: { fontFamily: fonts.regular, fontSize: 11, marginTop: 2 },
  statRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
  statCard: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  statValue: { fontFamily: fonts.bold, fontSize: 20 },
  statLabel: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  topTagRow: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignSelf: "flex-start",
    marginBottom: spacing.lg,
  },
  topTagText: { fontFamily: fonts.medium, fontSize: 12 },
});
