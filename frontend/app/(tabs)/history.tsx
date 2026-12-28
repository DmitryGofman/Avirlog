// History: what happened today when it opens, and every day before it under
// "All days". Both show a day the same way.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DaySummary } from "@/src/components/DaySummary";
import { LogForm, LogFormPayload } from "@/src/components/LogForm";
import { useTabBarSpace } from "@/src/components/TabBar";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { OrderToggle, useNewestFirst } from "@/src/components/NewestFirst";
import { LogRow } from "@/src/components/LogRow";
import { SkinArt } from "@/src/components/SkinArt";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { Glow } from "@/src/components/Glass";
import { useLogsChanged } from "@/src/hooks/use-logs-changed";
import { useTheme } from "@/src/context/ThemeContext";
import { hapticTick } from "@/src/lib/haptics";
import { settle } from "@/src/lib/insightsStats";
import { api, todayStr } from "@/src/lib/api";
import { BreathLog, fonts, NostrilState, radius, spacing, STATE_META } from "@/src/theme/theme";


interface DateRow {
  date: string;
  count: number;
  left: number;
  right: number;
  both: number;
}

function formatDate(d: string): string {
  return new Date(d + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "short",
    month: "long",
    day: "numeric",
    // The year only where it is not this one.
    year: d.slice(0, 4) === todayStr().slice(0, 4) ? undefined : "numeric",
  });
}

export default function HistoryScreen() {
  const { colors } = useTheme();

  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const barSpace = useTabBarSpace();

  const [dates, setDates] = useState<DateRow[] | null>(null);
  const [view, setView] = useState<"today" | "all">("today");
  // A day opened from the list of all days.
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayLogs, setDayLogs] = useState<BreathLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [editLog, setEditLog] = useState<BreathLog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BreathLog | null>(null);
  // Day-level delete, for clearing a burst of accidental logs.
  const [deleteDay, setDeleteDay] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Newest first by default, so today's logs are at the top without scrolling.
  const [newestFirst, toggleOrder] = useNewestFirst();

  // Sort here whatever order the server or the local store returns.
  const sortedDates = useMemo(() => {
    if (!dates) return dates;
    const out = [...dates].sort((a, b) => a.date.localeCompare(b.date));
    return newestFirst ? out.reverse() : out;
  }, [dates, newestFirst]);

  const sortedLogs = useMemo(() => {
    if (!dayLogs) return dayLogs;
    const out = [...dayLogs].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    return newestFirst ? out.reverse() : out;
  }, [dayLogs, newestFirst]);

  const settled = useMemo(() => settle(dayLogs ?? []), [dayLogs]);
  // Asked again at each load, not kept from the last render: the app may have
  // slept past midnight, and Today moves on to the new day.
  const dayNow = () => (view === "today" ? todayStr() : selectedDate);
  const day = dayNow();

  const orderToggle = <OrderToggle testID="history-order-toggle" newestFirst={newestFirst} onPress={toggleOrder} />;

  const loadDates = useCallback(async () => {
    try {
      setError(null);
      const data = await api<DateRow[]>("/logs/dates");
      setDates(data);
    } catch (e: any) {
      setError(e.message ?? "Could not load history");
    }
  }, []);

  // The day on screen, for the calls below that outlive a render. A slow answer
  // for a day that is no longer open is dropped.
  const shown = useRef<string | null>(null);
  const loadDay = useCallback(async (date: string, quiet = false) => {
    shown.current = date;
    if (!quiet) setDayLogs(null);
    try {
      setError(null);
      const data = await api<BreathLog[]>(`/logs?date=${date}`);
      if (shown.current === date) setDayLogs(data);
    } catch (e: any) {
      if (shown.current === date) setError(e.message ?? "Could not load logs");
    }
  }, []);

  const list = useRef<ScrollView>(null);
  const goToday = useCallback(() => {
    setView("today");
    setSelectedDate(null);
    loadDay(todayStr(), shown.current === todayStr());
    list.current?.scrollTo({ y: 0, animated: false });
  }, [loadDay]);
  const goAll = () => {
    shown.current = null;
    setView("all");
    setSelectedDate(null);
    setDayLogs(null);
    loadDates();
    list.current?.scrollTo({ y: 0, animated: false });
  };
  const openDate = (date: string) => {
    if (date === todayStr()) return goToday();
    setSelectedDate(date);
    loadDay(date);
    list.current?.scrollTo({ y: 0, animated: false });
  };

  // Tapping the tab always comes back to today; so does "3 logs today" on Log.
  const navigation = useNavigation();
  useEffect(() => navigation.addListener("tabPress" as never, goToday), [navigation, goToday]);
  const { at } = useLocalSearchParams<{ at?: string }>();
  useEffect(() => {
    if (at) goToday();
  }, [at, goToday]);

  const reloadDay = async () => {
    const now = dayNow();
    if (now) await loadDay(now, shown.current === now);
  };
  const refresh = () => {
    loadDates();
    reloadDay();
  };
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useFocusEffect(useCallback(() => latest.current(), []));
  useLogsChanged(refresh);

  const onRefresh = async () => {
    setRefreshing(true);
    if (dayNow()) await reloadDay();
    else await loadDates();
    setRefreshing(false);
  };

  const saveEdit = async (payload: LogFormPayload) => {
    if (!editLog) return;
    setSaving(true);
    try {
      await api(`/logs/${editLog.id}`, { method: "PATCH", body: payload });
      setEditLog(null);
      showToast("Log updated");
      await reloadDay();
      await loadDates();
    } catch (e: any) {
      showToast(e.message ?? "Could not update log", "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteDay = async () => {
    if (!deleteDay) return;
    setSaving(true);
    try {
      const res = await api<{ deleted?: number }>(`/logs?date=${deleteDay}`, { method: "DELETE" });
      setDeleteDay(null);
      showToast(`Deleted ${res?.deleted ?? 0} logs`);
      await loadDates();
      await reloadDay();
    } catch (e: any) {
      showToast(e.message ?? "Could not delete the day", "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api(`/logs/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      showToast("Log deleted");
      await reloadDay();
      await loadDates();
    } catch (e: any) {
      showToast(e.message ?? "Could not delete log", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Glow />
      <ScreenHeader
        index="04"
        title={selectedDate ? formatDate(selectedDate) : "History"}
        topInset={insets.top}
        above={
          selectedDate ? (
            <Pressable
              testID="history-back-button"
              onPress={goAll}
              style={styles.backRow}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
              <Text style={[styles.backText, { color: colors.onSurface }]}>All days</Text>
            </Pressable>
          ) : null
        }
      />

      {!selectedDate && (
        <View accessibilityRole="tablist" style={[styles.picker, { backgroundColor: colors.surfaceTertiary }]}>
          {(["today", "all"] as const).map((v) => {
            const on = v === view;
            return (
              <Pressable
                key={v}
                testID={`history-view-${v}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  if (on) return;
                  hapticTick();
                  if (v === "today") goToday();
                  else goAll();
                }}
                style={[styles.choice, on && { backgroundColor: colors.surfaceInverse }]}
              >
                <Text maxFontSizeMultiplier={1.3} style={[styles.choiceText, { color: on ? colors.onSurfaceInverse : colors.onSurface }]}>
                  {v === "today" ? "Today" : "All days"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <ScrollView
        ref={list}
        contentContainerStyle={[styles.scroll, { paddingBottom: barSpace + 10 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />
        }
        showsVerticalScrollIndicator={false}
      >
        {error && (
          <View style={styles.center}>
            <Text style={[styles.muted, { color: colors.error }]}>{error}</Text>
            <Text
              style={[styles.retry, { color: colors.onSurfaceTertiary }]}
              onPress={() => (day ? loadDay(day) : loadDates())}
            >
              Tap to retry
            </Text>
          </View>
        )}

        {!day && (
          <>
            {!!dates?.length && <View style={styles.orderRow}>{orderToggle}</View>}
            {dates === null && !error && (
              <View style={styles.center}>
                <ActivityIndicator color={colors.brand} />
              </View>
            )}
            {dates !== null && dates.length === 0 && !error && (
              <View testID="history-empty-state" style={styles.center}>
                <Ionicons name="calendar-clear-outline" size={40} color={colors.onSurfaceTertiary} />
                <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>No history yet</Text>
                <Text style={[styles.muted, { color: colors.onSurfaceTertiary }]}>
                  Your logged days will appear here.
                </Text>
              </View>
            )}
            {sortedDates?.map((d) => {
              const total = d.count;
              return (
                <Pressable
                  key={d.date}
                  testID={`history-date-${d.date}`}
                  onPress={() => openDate(d.date)}
                  style={({ pressed }) => [
                    styles.dateCard,

                    {
                      backgroundColor: colors.surfaceSecondary,
                      borderColor: colors.border,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={styles.dateCardLeft}>
                    <Text style={[styles.dateLabel, { color: colors.onSurface }]}>
                      {formatDate(d.date)}
                    </Text>
                    <Text style={[styles.dateCount,  { color: colors.onSurfaceTertiary }]}>
                      {total} {total === 1 ? "log" : "logs"}
                    </Text>
                    <View style={[styles.miniBar]}>
                      {(["left", "right", "both"] as NostrilState[]).map((s) =>
                        d[s] > 0 ? (
                          <View
                            key={s}
                            style={{ flex: d[s], backgroundColor: colors[STATE_META[s].colorKey] }}
                          />
                        ) : null,
                      )}
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
                </Pressable>
              );
            })}
          </>
        )}

        {day && (
          <>
            {dayLogs === null && !error && (
              <View style={styles.center}>
                <ActivityIndicator color={colors.brand} />
              </View>
            )}
            {settled.logs.length > 0 && (
              <>
                <DaySummary date={day} logs={settled.logs} />
                <View style={styles.timelineHead}>
                  <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.onSurface }]}>Timeline</Text>
                  {orderToggle}
                </View>
              </>
            )}
            {sortedLogs?.map((log) => (
              <LogRow
                retapped={settled.skipped.has(log)}
                key={log.id}
                log={log}
                onEdit={(l) => setEditLog(l)}
                onDelete={(l) => setDeleteTarget(l)}
              />
            ))}
            {dayLogs !== null && dayLogs.length > 0 && (
              <Pressable
                testID="delete-day-button"
                // The day of the logs on screen: past midnight, "today" is already another.
                onPress={() => setDeleteDay(dayLogs[0].local_date)}
                style={({ pressed }) => [styles.deleteDayBtn, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="trash-outline" size={15} color={colors.error} />
                <Text style={[styles.deleteDayText, { color: colors.error }]}>
                  {dayLogs.length === 1 ? "Delete the only log" : `Delete all ${dayLogs.length} logs`} {view === "today" ? "of today" : "on this day"}
                </Text>
              </Pressable>
            )}
            {dayLogs?.length === 0 && view === "today" && !error && (
              <View testID="today-empty-state" style={styles.center}>
                <View style={{ marginBottom: 10 }}><SkinArt height={132} /></View>
                <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>No logs yet today</Text>
                <Text style={[styles.muted, { color: colors.onSurfaceTertiary }]}>Tap Left, Right, or Both to begin.</Text>
              </View>
            )}
            {dayLogs?.length === 0 && view === "all" && !error && (
              <View style={styles.center}>
                <Text style={[styles.muted, { color: colors.onSurfaceTertiary }]}>
                  No logs on this day.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Sheet visible={!!editLog} onClose={() => setEditLog(null)} title="Edit log">
        {editLog && (
          <LogForm
            key={editLog.id}
            initial={editLog}
            showStatePicker
            saving={saving}
            onSave={saveEdit}
            saveLabel="Save changes"
          />
        )}
      </Sheet>

      <Sheet visible={!!deleteDay} onClose={() => setDeleteDay(null)} title="Delete this whole day?">
        <Text style={[styles.deleteText, { color: colors.onSurfaceTertiary }]}>
          Every log on {deleteDay ? formatDate(deleteDay) : "this day"} will be removed. This
          cannot be undone.
        </Text>
        <Pressable
          testID="confirm-delete-day-button"
          onPress={confirmDeleteDay}
          disabled={saving}
          style={[styles.deleteBtn,  { backgroundColor: colors.error, opacity: saving ? 0.7 : 1 }]}
        >
          {saving ? (
            <ActivityIndicator color={colors.onError} />
          ) : (
            <Text style={[styles.deleteBtnText, { color: colors.onError }]}>Delete all logs that day</Text>
          )}
        </Pressable>
        <Pressable testID="cancel-delete-day-button" onPress={() => setDeleteDay(null)} style={styles.cancelBtn}>
          <Text style={[styles.cancelText, { color: colors.onSurfaceTertiary }]}>Cancel</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete this log?">
        <Text style={[styles.deleteText, { color: colors.onSurfaceTertiary }]}>
          This cannot be undone.
        </Text>
        <Pressable
          testID="confirm-delete-button"
          onPress={confirmDelete}
          disabled={saving}
          style={[styles.deleteBtn,  { backgroundColor: colors.error, opacity: saving ? 0.7 : 1 }]}
        >
          {saving ? (
            <ActivityIndicator color={colors.onError} />
          ) : (
            <Text style={[styles.deleteBtnText, { color: colors.onError }]}>Delete log</Text>
          )}
        </Pressable>
        <Pressable
          testID="cancel-delete-button"
          onPress={() => setDeleteTarget(null)}
          style={styles.cancelBtn}
        >
          <Text style={[styles.cancelText, { color: colors.onSurfaceTertiary }]}>Cancel</Text>
        </Pressable>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: spacing.lg },
  backRow: { flexDirection: "row", alignItems: "center", marginBottom: spacing.sm },
  backText: { fontFamily: fonts.medium, fontSize: 14 },
  title: { fontFamily: fonts.bold, fontSize: 26, letterSpacing: -0.5 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, marginTop: 2 },
  scroll: { paddingHorizontal: 16, paddingBottom: spacing.xxl },
  center: { alignItems: "center", paddingVertical: spacing.xxxl, gap: spacing.sm },
  muted: { fontFamily: fonts.regular, fontSize: 14, textAlign: "center" },
  retry: { fontFamily: fonts.medium, fontSize: 14 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 17 },
  dateCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  dateCardLeft: { flex: 1, marginRight: spacing.md },
  dateLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  dateCount: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  miniBar: {
    flexDirection: "row",
    height: 6,
    borderRadius: radius.pill,
    overflow: "hidden",
    marginTop: spacing.sm,
  },
  picker: { flexDirection: "row", marginHorizontal: 16, marginBottom: 14, padding: 4, borderRadius: 26 },
  choice: { flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  choiceText: { fontFamily: fonts.semibold, fontSize: 15 },
  timelineHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm, marginBottom: spacing.md },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 16 },
  orderRow: { flexDirection: "row", justifyContent: "flex-end", marginBottom: spacing.md },
  deleteDayBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  deleteDayText: { fontFamily: fonts.medium, fontSize: 13.5 },
  deleteText: { fontFamily: fonts.regular, fontSize: 14, marginBottom: spacing.lg },
  deleteBtn: {
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteBtnText: { fontFamily: fonts.bold, fontSize: 16 },
  cancelBtn: { height: 44, alignItems: "center", justifyContent: "center", marginTop: spacing.xs },
  cancelText: { fontFamily: fonts.medium, fontSize: 14 },
});
