import { SkinArt } from "@/src/components/SkinArt";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ResearchCard } from "@/src/components/ResearchCard";
import { useTabBarSpace } from "@/src/components/TabBar";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { Glow } from "@/src/components/Glass";
import { useLogsChanged } from "@/src/hooks/use-logs-changed";
import { useTheme } from "@/src/context/ThemeContext";
import { CalendarView } from "@/src/components/insights/CalendarView";
import { DayStrips } from "@/src/components/insights/DayStrips";
import { HourDial } from "@/src/components/insights/HourDial";
import { LunarPanel } from "@/src/components/insights/LunarPanel";
import { BalanceLine } from "@/src/components/insights/BalanceLine";
import { SwitchCard } from "@/src/components/insights/SwitchCard";
import { WeekdayBars } from "@/src/components/insights/WeekdayBars";
import { settle } from "@/src/lib/insightsStats";
import { api, daysAgoStr, todayStr } from "@/src/lib/api";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
import { BreathLog, fonts, NostrilState, radius, spacing, STATE_META } from "@/src/theme/theme";



const STATE_KEYS = Object.keys(STATE_META) as NostrilState[];

function avgOf(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

export default function InsightsScreen() {
  const { colors } = useTheme();
  const prefs = useDevicePrefs();

  const insets = useSafeAreaInsets();
  const barSpace = useTabBarSpace();
  const [logs, setLogs] = useState<BreathLog[] | null>(null);
  const [retaps, setRetaps] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pulls, setPulls] = useState(0);
  // Older logs than the last 30 days: the calendar can still show them.
  const [older, setOlder] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api<BreathLog[]>(`/logs?start=${daysAgoStr(29)}&end=${todayStr()}`);
      if (!data.length) setOlder((await api<unknown[]>("/logs/dates")).length > 0);
      const settled = settle(data);
      setLogs(settled.logs);
      setRetaps(settled.skipped.size);
    } catch (e: any) {
      setError(e.message ?? "Could not load insights");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useLogsChanged(load);

  const onRefresh = async () => {
    setRefreshing(true);
    setPulls((n) => n + 1);
    await load();
    setRefreshing(false);
  };

  // ----- derived data -----
  const last7 = Array.from({ length: 7 }, (_, i) => daysAgoStr(6 - i));
  const byDate: Record<string, BreathLog[]> = {};
  logs?.forEach((l) => {
    (byDate[l.local_date] = byDate[l.local_date] ?? []).push(l);
  });

  const dayBars = last7.map((d) => {
    const dayLogs = byDate[d] ?? [];
    const counts: Record<NostrilState, number> = { left: 0, right: 0, both: 0 };
    dayLogs.forEach((l) => (counts[l.nostril_state] += 1));
    return { date: d, counts, total: dayLogs.length };
  });
  const maxDayTotal = Math.max(1, ...dayBars.map((b) => b.total));

  const metricBars = (key: "mood_score" | "energy_score" | "focus_score") =>
    last7.map((d) => {
      const vals = (byDate[d] ?? []).map((l) => l[key]).filter((v): v is number => v != null);
      return { date: d, avg: avgOf(vals) };
    });

  // ----- correlation cards -----
  const totalLogs = logs?.length ?? 0;
  const distinctDays = Object.keys(byDate).length;
  const enoughData = totalLogs >= 10 && distinctDays >= 3;

  const correlations: string[] = [];
  if (logs && enoughData) {
    const overallCounts: Record<NostrilState, number> = { left: 0, right: 0, both: 0 };
    logs.forEach((l) => (overallCounts[l.nostril_state] += 1));

    const tagLogs: Record<string, BreathLog[]> = {};
    logs.forEach((l) => l.tags.forEach((t) => (tagLogs[t] = tagLogs[t] ?? []).push(l)));

    Object.entries(tagLogs).forEach(([tag, tlogs]) => {
      if (tlogs.length < 3) return;
      const tc: Record<NostrilState, number> = { left: 0, right: 0, both: 0 };
      tlogs.forEach((l) => (tc[l.nostril_state] += 1));
      STATE_KEYS.forEach((s) => {
        const tagShare = tc[s] / tlogs.length;
        const overallShare = overallCounts[s] / totalLogs;
        if (tagShare >= overallShare + 0.15 && tc[s] >= 2) {
          correlations.push(
            `${STATE_META[s].label} nostril appears more often during ${tag} logs.`,
          );
        }
      });
    });

    (["focus_score", "mood_score", "energy_score"] as const).forEach((metric) => {
      const label = metric === "focus_score" ? "focus" : metric === "mood_score" ? "mood" : "energy";
      const byState = STATE_KEYS.map((s) => {
        const vals = logs
          .filter((l) => l.nostril_state === s)
          .map((l) => l[metric])
          .filter((v): v is number => v != null);
        return { state: s, avg: avgOf(vals), n: vals.length };
      }).filter((x) => x.avg != null && x.n >= 3);
      if (byState.length >= 2) {
        const best = byState.sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0))[0];
        correlations.push(
          `Average ${label} is highest when state is ${STATE_META[best.state].label} (${best.avg}).`,
        );
      }
    });
  }
  const shownCorrelations = correlations.slice(0, 5);

  const dayInitial = (d: string) =>
    new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "narrow" });

  const renderMetricChart = (title: string, key: "mood_score" | "energy_score" | "focus_score") => {
    const bars = metricBars(key);
    const hasAny = bars.some((b) => b.avg != null);
    return (
      <View
        key={key}
        style={[styles.card,  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
      >
        <Text style={[styles.cardTitle,  { color: colors.onSurface }]}>{title} (1–10)</Text>
        {hasAny ? (
          <View style={styles.chartRow}>
            {bars.map((b) => (
              <View key={b.date} style={styles.chartCol}>
                <View style={styles.chartColBarArea}>
                  <Text style={{fontFamily:fonts.bold,fontSize:12,color:colors.onSurface}}>{b.avg ?? "–"}</Text>
                  <View
                    style={[
                      styles.metricBar,

                      {
                        height: b.avg != null ? Math.max(4, (b.avg / 10) * 55) : 2,
                        backgroundColor: b.avg != null ? colors.brand : colors.divider,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.chartDayLabel,  { color: colors.onSurfaceTertiary }]}>
                  {dayInitial(b.date)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.muted, { color: colors.onSurfaceTertiary }]}>
            No scores recorded yet. Add context to your logs.
          </Text>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Glow />
      <ScreenHeader index="03" title="Insights" topInset={insets.top} />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: barSpace + 10 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />
        }
        showsVerticalScrollIndicator={false}
      >
        {logs === null && !error && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.brand} />
          </View>
        )}

        {error && (
          <View style={styles.center}>
            <Text style={[styles.muted, { color: colors.error }]}>{error}</Text>
            <Text style={[styles.retry, { color: colors.onSurfaceTertiary }]} onPress={load}>
              Tap to retry
            </Text>
          </View>
        )}

        {logs !== null && !error && totalLogs === 0 && !older && (
          <View testID="insights-empty-state" style={styles.center}>
            <View style={{marginBottom:18}}><SkinArt height={132} /></View>
            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>Keep tracking</Text>
            <Text style={[styles.muted, { color: colors.onSurfaceTertiary }]}>
              Pattern will appear after more logs.
            </Text>
          </View>
        )}

        {logs !== null && !error && totalLogs > 0 && <SwitchCard logs={logs} periodLabel="last 30 days" retaps={retaps} />}
        {logs !== null && !error && (totalLogs > 0 || older) && <CalendarView refresh={pulls} />}

        {logs !== null && !error && totalLogs > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.onSurface, fontFamily: fonts.semibold, fontSize: 18 }]}>Last 30 days</Text>
            <View
              testID="insights-dominance-chart"
              style={[styles.card,  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
            >
              <Text style={[styles.cardTitle,  { color: colors.onSurface }]}>Nostril dominance, last 7 days</Text>
              <View style={styles.chartRow}>
                {dayBars.map((b) => (
                  <View key={b.date} style={styles.chartCol}>
                    <View style={styles.chartColBarArea}>
                      <View style={[styles.stackedBar]}>
                        {STATE_KEYS.map((s) =>
                          b.counts[s] > 0 ? (
                            <View
                              key={s}
                              style={{
                                height: (b.counts[s] / maxDayTotal) * 72,
                                backgroundColor: colors[STATE_META[s].colorKey],
                                width: "100%",
                              }}
                            />
                          ) : null,
                        )}
                      </View>
                    </View>
                    <Text style={[styles.chartDayLabel,  { color: colors.onSurfaceTertiary }]}>
                      {dayInitial(b.date)}
                    </Text>
                  </View>
                ))}
              </View>
              <View style={styles.legendRow}>
                {STATE_KEYS.map((s) => (
                  <View key={s} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: colors[STATE_META[s].colorKey] }]} />
                    <Text style={[styles.legendText, { color: colors.onSurfaceTertiary }]}>
                      {STATE_META[s].label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <BalanceLine logs={logs} />
            <HourDial logs={logs} />
            <WeekdayBars logs={logs} />
            <DayStrips logs={logs} endDate={todayStr()} />

            {prefs.insights_show_scores && (
              <>
                {renderMetricChart("Mood over time", "mood_score")}
                {renderMetricChart("Energy over time", "energy_score")}
                {renderMetricChart("Focus over time", "focus_score")}
              </>
            )}

            <Text style={[styles.sectionTitle,  { color: colors.onSurfaceTertiary }]}>Patterns</Text>
            {enoughData && shownCorrelations.length > 0 ? (
              shownCorrelations.map((c, i) => (
                <View
                  key={i}
                  testID={`insights-pattern-card-${i}`}
                  style={[styles.patternCard,  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
                >
                  <View style={[styles.patternDot, { backgroundColor: colors.brand }]} />
                  <Text style={[styles.patternText, { color: colors.onSurfaceSecondary }]}>{c}</Text>
                </View>
              ))
            ) : (
              <View
                testID="insights-patterns-locked"
                style={[styles.patternCard,  { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}
              >
                <Text style={[styles.patternText, { color: colors.onSurfaceTertiary }]}>
                  Log for a few more days to unlock useful patterns.
                </Text>
              </View>
            )}
          </>
        )}
        {prefs.lunar_panel && !error && <LunarPanel />}
        <ResearchCard />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: spacing.lg },
  title: { fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.5 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, marginTop: 2 },
  scroll: { paddingHorizontal: 16, paddingBottom: spacing.xxl },
  center: { alignItems: "center", paddingVertical: spacing.xxxl },
  emptyImage: { width: 160, height: 120, borderRadius: radius.md, marginBottom: spacing.lg },
  emptyBox: {
    width: 200,
    height: 90,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.lg,
  },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 17, marginBottom: spacing.xs },
  muted: { fontFamily: fonts.regular, fontSize: 14, textAlign: "center" },
  retry: { fontFamily: fonts.medium, fontSize: 14, marginTop: spacing.sm },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 15, marginBottom: spacing.md },
  chartRow: { flexDirection: "row", gap: spacing.sm },
  chartCol: { flex: 1, alignItems: "center" },
  chartColBarArea: { height: 76, justifyContent: "flex-end", width: "100%", alignItems: "center" },
  stackedBar: {
    width: 18,
    borderRadius: 4,
    overflow: "hidden",
    flexDirection: "column-reverse",
  },
  metricBar: { width: 18, borderRadius: 0 },
  chartDayLabel: { fontFamily: fonts.medium, fontSize: 11, marginTop: spacing.xs },
  legendRow: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: fonts.medium, fontSize: 12 },
  sectionTitle: {
    fontFamily: fonts.medium,
    fontSize: 13,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  patternCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  patternDot: { width: 8, height: 8, borderRadius: 4 },
  patternText: { fontFamily: fonts.regular, fontSize: 14, flex: 1, lineHeight: 20 },
});
