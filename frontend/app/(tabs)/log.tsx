import { useFocusEffect, useRouter } from "expo-router";
import Animated, { FadeInLeft, useReducedMotion } from "react-native-reanimated";
import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BreathPad } from "@/src/components/BreathPad";
import { Prism } from "@/src/components/Prism";
import { Masthead } from "@/src/components/ScreenHeader";
import { SliderBlend } from "@/src/components/SliderBlend";
import { hapticFailed, hapticLogged, hapticPress } from "@/src/lib/haptics";
import { LogForm, LogFormPayload } from "@/src/components/LogForm";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import { api, todayStr } from "@/src/lib/api";
import { blendToState } from "@/src/lib/blend";
import {
  clearBreathPrompts,
  keepsCard,
  ReminderConfig,
  scheduleNextReminder,
} from "@/src/lib/notifications";
import { setWidgetAdvanced } from "@/src/lib/widgetBridge";
import { pickMessage, SWARA } from "@/src/lib/swara";
import { BreathLog, fonts, NostrilState, STATE_META } from "@/src/theme/theme";

export default function QuickLogScreen() {
  const reduced = useReducedMotion();
  const { colors } = useTheme();
  const [logs, setLogs] = useState<BreathLog[]>([]);
  const [date, setDate] = useState(new Date());
  const { width, height } = useWindowDimensions();
  const size = Math.min(width, 520, height * 0.54);
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [creating, setCreating] = useState<NostrilState | null>(null);
  const [activeLog, setActiveLog] = useState<BreathLog | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [moodJournaling, setMoodJournaling] = useState(true);
  const [advanced, setAdvanced] = useState(false);
  const [advancedStyle, setAdvancedStyle] = useState<"blend" | "pad">("blend");
  const [guidance, setGuidance] = useState("");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let day = "";
      function refresh() {
        const next = todayStr();
        if (day === next) return;
        day = next;
        setDate(new Date());
        api<BreathLog[]>(`/logs?date=${day}`)
          .then((rows) => {
            if (active && day === next)
              setLogs([...rows].sort((a, b) => a.created_at.localeCompare(b.created_at)));
          })
          .catch(() => {
            if (active) showToast("Could not load today’s entries", "error");
          });
      }
      refresh();
      const timer = setInterval(refresh, 30000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [showToast]),
  );

  useFocusEffect(
    useCallback(() => {
      api<{ mood_journaling?: boolean; advanced_logging?: boolean; advanced_style?: "blend" | "pad" }>(
        "/settings",
      )
        .then((s) => {
          setMoodJournaling(s.mood_journaling ?? true);
          setAdvanced(s.advanced_logging ?? false);
          setAdvancedStyle(s.advanced_style ?? "blend");
          // Keep the widget + Live Activity in sync with Advanced logging.
          // Both advanced forms map to the widget's preset-blend buttons — a
          // two-axis pad has no home-screen equivalent.
          setWidgetAdvanced(s.advanced_logging ?? false);
        })
        .catch(() => {});
    }, []),
  );

  const logState = async (
    state: NostrilState,
    blend?: number,
    // Breath-pad logs carry how open each nostril is, on top of the balance.
    sides?: { left_open: number; right_open: number },
  ) => {
    if (creating) return;
    setCreating(state);

    hapticPress();
    try {
      const log = await api<BreathLog>("/logs", {
        method: "POST",
        body: {
          nostril_state: state,
          ...(blend != null ? { blend } : {}),
          ...(sides ?? {}),
          tags: [],
          local_date: todayStr(),
          local_hour: new Date().getHours(),
          tz_offset_minutes: -new Date().getTimezoneOffset(),
        },
      });
      // The confirming beat — the log is on disk, not just requested.
      hapticLogged();
      // Take down the reminder you just answered and restart the cadence from
      // this log, as a log on the widget or a notification does. With "Both"
      // or "Live only" the Live Activity is replaced by the next countdown
      // rather than closed (an in-app log used to leave no card at all).
      api<ReminderConfig>("/settings")
        .catch(() => null)
        .then(async (cfg) => {
          await clearBreathPrompts({ keepCard: keepsCard(cfg) });
          if (cfg?.reminder_enabled) await scheduleNextReminder(cfg);
        })
        .catch(() => {});
      setLogs((prev) => [
        ...prev.filter((row) => row.local_date === log.local_date && row.id !== log.id),
        log,
      ]);
      if (moodJournaling) {
        setGuidance(pickMessage(state));
        setActiveLog(log);
        setSheetOpen(true);
      } else showToast(`Logged · ${STATE_META[state].label}`);
    } catch (e: any) {
      hapticFailed();
      showToast(e.message ?? "Could not save log", "error");
    } finally {
      setCreating(null);
    }
  };

  const saveContext = async (payload: LogFormPayload) => {
    if (!activeLog) return;
    setSaving(true);
    try {
      await api(`/logs/${activeLog.id}`, { method: "PATCH", body: payload });
      setSheetOpen(false);
      showToast("Entry saved");
    } catch (e: any) {
      showToast(e.message ?? "Could not save details", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      testID="quick-log-screen"
      style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <View style={{ marginHorizontal: 16 }}>
          <Masthead large />
          <Text
            style={{
              fontFamily: fonts.semibold,
              fontSize: 14,
              letterSpacing: 0.6,
              color: colors.onSurface,
              textTransform: "uppercase",
              marginTop: 11,
              marginBottom: 10,
            }}
          >
            {date.toLocaleDateString("en-GB", { weekday: "long" })},{" "}
            {date.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
          </Text>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: fonts.display,
              fontSize: size * 0.152,
              lineHeight: size * 0.145,
              letterSpacing: -size * 0.009,
              color: colors.onSurface,
              paddingBottom: 12,
            }}
          >
            Notice your{"\n"}breath
          </Text>
        </View>
        <View style={{ flexGrow: 1, flexBasis: advanced ? 200 : 204, maxHeight: 540 }}>
          <Prism labels disabled={!!creating} onLog={logState} />
        </View>
        {advanced && advancedStyle === "pad" ? (
          <View style={{ marginHorizontal: 16, marginTop: 13 }}>
            <BreathPad
              disabled={!!creating}
              onLog={(p) => logState(blendToState(p.blend), p.blend, { left_open: p.left_open, right_open: p.right_open })}
            />
          </View>
        ) : advanced ? (
          <SliderBlend disabled={!!creating} onLog={(right) => logState(blendToState(right), right)} />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open today’s entries"
          onPress={() => router.push("/today")}
          style={{
            borderTopWidth: 2,
            borderColor: colors.onSurface,
            marginHorizontal: 16,
            marginTop: 13,
            paddingVertical: 12,
            gap: 10,
          }}
        >
          <Text
            style={{ fontFamily: fonts.semibold, fontSize: 22, letterSpacing: -0.5, color: colors.onSurface }}
          >
            {logs.length} {logs.length === 1 ? "log" : "logs"} today
          </Text>
          <View style={{ height: 20, borderWidth: 1, borderColor: colors.border, flexDirection: "row" }}>
            {logs.map((log) => (
              <Animated.View
                entering={reduced ? undefined : FadeInLeft.duration(230)}
                key={log.id}
                style={{
                  flex: 1,
                  backgroundColor: colors[STATE_META[log.nostril_state].colorKey],
                  borderRightWidth: logs.length > 80 ? 0 : 1,
                  borderColor: colors.surface,
                }}
              />
            ))}
          </View>
        </Pressable>
      </ScrollView>
      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={
          activeLog
            ? `${STATE_META[activeLog.nostril_state].label} · ${SWARA[activeLog.nostril_state].sanskrit}`
            : "Journal entry"
        }
      >
        <Text style={{ fontFamily: fonts.medium, color: colors.onSurfaceSecondary, marginBottom: 16 }}>
          {guidance}
        </Text>
        <LogForm
          key={activeLog?.id}
          saving={saving}
          onSave={saveContext}
          onSkip={() => setSheetOpen(false)}
        />
      </Sheet>
    </View>
  );
}
