import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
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

import { LogForm, LogFormPayload } from "@/src/components/LogForm";
import { useTabBarSpace } from "@/src/components/TabBar";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { LogRow } from "@/src/components/LogRow";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import { api } from "@/src/lib/api";
import { BreathLog, fonts, NostrilState, radius, spacing, STATE_META } from "@/src/theme/theme";
import { storage } from "@/src/utils/storage";

// Kept on the device: which way History lists days and logs.
const NEWEST_FIRST_KEY = "avirlog_history_newest_first";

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
    year: "numeric",
  });
}

export default function HistoryScreen() {
  const { colors } = useTheme();

  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const barSpace = useTabBarSpace();

  const [dates, setDates] = useState<DateRow[] | null>(null);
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
  const [newestFirst, setNewestFirst] = useState(true);

  useEffect(() => {
    storage
      .getItem<boolean>(NEWEST_FIRST_KEY, true)
      .then((v) => setNewestFirst(v !== false))
      .catch(() => {});
  }, []);

  const toggleOrder = () => {
    const next = !newestFirst;
    setNewestFirst(next);
    storage.setItem(NEWEST_FIRST_KEY, next).catch(() => {});
  };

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

  const orderToggle = (
    <Pressable
      testID="history-order-toggle"
      accessibilityRole="button"
      accessibilityLabel={newestFirst ? "Showing newest first. Tap for oldest first." : "Showing oldest first. Tap for newest first."}
      onPress={toggleOrder}
      hitSlop={8}
      style={({ pressed }) => [styles.orderBtn, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={newestFirst ? "arrow-down" : "arrow-up"} size={14} color={colors.onSurface} />
      <Text style={[styles.orderText, { color: colors.onSurface }]}>
        {newestFirst ? "Newest first" : "Oldest first"}
      </Text>
    </Pressable>
  );

  const loadDates = useCallback(async () => {
    try {
      setError(null);
      const data = await api<DateRow[]>("/logs/dates");
      setDates(data);
    } catch (e: any) {
      setError(e.message ?? "Could not load history");
    }
  }, []);

  const loadDay = useCallback(async (date: string) => {
    setDayLogs(null);
    try {
      const data = await api<BreathLog[]>(`/logs?date=${date}`);
      setDayLogs(data);
    } catch (e: any) {
      setError(e.message ?? "Could not load logs");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDates();
      if (selectedDate) loadDay(selectedDate);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadDates]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    if (selectedDate) await loadDay(selectedDate);
    else await loadDates();
    setRefreshing(false);
  };

  const openDate = (date: string) => {
    setSelectedDate(date);
    loadDay(date);
  };

  const saveEdit = async (payload: LogFormPayload) => {
    if (!editLog) return;
    setSaving(true);
    try {
      await api(`/logs/${editLog.id}`, { method: "PATCH", body: payload });
      setEditLog(null);
      showToast("Log updated");
      if (selectedDate) await loadDay(selectedDate);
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
      if (selectedDate) await loadDay(selectedDate);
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
      if (selectedDate) await loadDay(selectedDate);
      await loadDates();
    } catch (e: any) {
      showToast(e.message ?? "Could not delete log", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <ScreenHeader
        index="04"
        title={selectedDate ? formatDate(selectedDate) : "History"}
        subtitle={selectedDate ? undefined : "Journal archive"}
        topInset={insets.top}
        above={
          selectedDate ? (
            <Pressable
              testID="history-back-button"
              onPress={() => {
                setSelectedDate(null);
                setDayLogs(null);
              }}
              style={styles.backRow}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={20} color={colors.onSurface} />
              <Text style={[styles.backText, { color: colors.onSurface }]}>All dates</Text>
            </Pressable>
          ) : null
        }
      />

      <ScrollView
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
              onPress={() => (selectedDate ? loadDay(selectedDate) : loadDates())}
            >
              Tap to retry
            </Text>
          </View>
        )}

        {((!selectedDate && !!dates?.length) || (selectedDate && !!dayLogs?.length)) && (
          <View style={styles.orderRow}>{orderToggle}</View>
        )}

        {!selectedDate && (
          <>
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

        {selectedDate && (
          <>
            {dayLogs === null && !error && (
              <View style={styles.center}>
                <ActivityIndicator color={colors.brand} />
              </View>
            )}
            {sortedLogs?.map((log) => (
              <LogRow
                key={log.id}
                log={log}
                onEdit={(l) => setEditLog(l)}
                onDelete={(l) => setDeleteTarget(l)}
              />
            ))}
            {dayLogs !== null && dayLogs.length > 0 && (
              <Pressable
                testID="delete-day-button"
                onPress={() => setDeleteDay(selectedDate)}
                style={({ pressed }) => [styles.deleteDayBtn, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="trash-outline" size={15} color={colors.error} />
                <Text style={[styles.deleteDayText, { color: colors.error }]}>
                  Delete all {dayLogs.length} logs on this day
                </Text>
              </Pressable>
            )}
            {dayLogs !== null && dayLogs.length === 0 && (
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
  orderRow: { flexDirection: "row", justifyContent: "flex-end", marginBottom: spacing.md },
  orderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  orderText: { fontFamily: fonts.medium, fontSize: 13 },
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
