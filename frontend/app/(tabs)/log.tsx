import { useFocusEffect, useRouter } from "expo-router";
import Animated, { FadeInLeft, useReducedMotion } from "react-native-reanimated";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated as RNAnimated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { BannerBlend } from "@/src/components/BannerBlend";
import { BannerButtons } from "@/src/components/BannerButtons";
import { BreathPad, BreathPadLog } from "@/src/components/BreathPad";
import { LivingSky, useSkyPalette } from "@/src/components/LivingSky";
import { IceFireEffect, IceFireEffectHandle } from "@/src/components/IceFireEffect";
import { SkyBadge } from "@/src/components/SkyLine";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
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
import { afterLog, ReminderConfig } from "@/src/lib/notifications";
import { setWidgetAdvanced } from "@/src/lib/widgetBridge";
import { pickMessage, SWARA } from "@/src/lib/swara";
import { BreathLog, fonts, NostrilState, STATE_META } from "@/src/theme/theme";

export default function QuickLogScreen() {
  const reduced = useReducedMotion();
  const { colors, logStyle } = useTheme();
  const sky = useSkyPalette();
  const prefs = useDevicePrefs();
  const fx = useRef<IceFireEffectHandle>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const [tip, setTip] = useState<{ state: NostrilState; text: string } | null>(null);
  const tipFade = useRef(new RNAnimated.Value(0)).current;
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTip = useCallback(
    (state: NostrilState) => {
      if (tipTimer.current) clearTimeout(tipTimer.current);
      setTip({ state, text: pickMessage(state) });
      tipFade.setValue(0);
      RNAnimated.timing(tipFade, { toValue: 1, duration: 350, useNativeDriver: true }).start();
      tipTimer.current = setTimeout(() => {
        RNAnimated.timing(tipFade, { toValue: 0, duration: 600, useNativeDriver: true }).start(() => setTip(null));
      }, 9000);
    },
    [tipFade],
  );
  useEffect(() => () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
  }, []);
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
  const [moodJournaling, setMoodJournaling] = useState(false);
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
          setMoodJournaling(s.mood_journaling ?? false);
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
    // The effect answers the tap at once, and switches at once on the next
    // tap: it does not wait for the save.
    fx.current?.trigger(state);
    hapticPress();
    // Quick taps are each a log. They are saved one after another, in order,
    // not dropped while an earlier one is still being written.
    const turn = saveQueue.current.then(() => saveLog(state, blend, sides));
    saveQueue.current = turn.catch(() => {});
    return turn;
  };

  const saveLog = async (
    state: NostrilState,
    blend?: number,
    sides?: { left_open: number; right_open: number },
  ) => {
    setCreating(state);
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
      // Take down the reminder you just answered — the Live Activity window AND
      // the notification still sitting in Notification Centre — and restart the
      // reminder cadence from this log, so the next one is a full interval away
      // rather than whenever the previous batch happened to have it.
      api<ReminderConfig>("/settings")
        .then(afterLog)
        .catch(() => {});
      setLogs((prev) => [
        ...prev.filter((row) => row.local_date === log.local_date && row.id !== log.id),
        log,
      ]);
      if (moodJournaling) {
        setGuidance(pickMessage(state));
        setActiveLog(log);
        // The sheet is a native Modal and would cover the burst: let the
        // effect read first, then slide the sheet up.
        setTimeout(() => setSheetOpen(true), 1200);
      } else if (prefs.suggest_activity) {
        // A quiet one-line tip at the bottom; it fades on its own.
        showTip(state);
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

  const logPad = (p: BreathPadLog) =>
    logState(blendToState(p.blend), p.blend, { left_open: p.left_open, right_open: p.right_open });
  const pad = advanced && advancedStyle === "pad";
  const dateLine = `${date.toLocaleDateString(undefined, { weekday: "long" })}, ${date.toLocaleDateString(
    undefined,
    { day: "numeric", month: "long" },
  )}`;
  const count = `${logs.length} ${logs.length === 1 ? "log" : "logs"} today`;
  const sheet = (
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
      <LogForm key={activeLog?.id} saving={saving} onSave={saveContext} onSkip={() => setSheetOpen(false)} />
    </Sheet>
  );

  // Living Banners: the valley on your real clock, with the cloth flags as
  // the three buttons. The chrome goes light over the scene whatever the theme.
  if (logStyle === "banners") {
    const lit = { color: sky.text };
    // On all but the shortest phones, leave a strip of open sky between the
    // heading and the rod: that is where the moon crosses.
    const tall = height >= 740;
    return (
      <View testID="quick-log-screen" style={[scene.root, { paddingTop: insets.top + 16 }]}>
        <LivingSky moonY={tall ? insets.top + 16 + 82 + 40 : undefined} />
        <View style={scene.topLine}>
          <Text style={[scene.text, scene.date, lit, { opacity: 0.78 }]}>{dateLine}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <SkyBadge color={sky.text} shadow />
          <Pressable
            testID="log-learn-button"
            accessibilityRole="button"
            accessibilityLabel="Breath guide"
            hitSlop={10}
            onPress={() => router.push("/learn")}
            style={scene.round}
          >
            <Feather name="book-open" size={17} color={sky.text} />
          </Pressable>
          </View>
        </View>
        <Text accessibilityRole="header" style={[scene.text, scene.title, lit, tall && { marginBottom: 92 }]}>
          What is dominant now?
        </Text>
        <View style={scene.buttons}>
          {pad ? (
            <BreathPad disabled={!!creating} onScene onLog={logPad} />
          ) : advanced ? (
            <BannerBlend disabled={!!creating} onLog={(r) => logState(blendToState(r), r)} />
          ) : (
            <BannerButtons disabled={false} onLog={logState} />
          )}
        </View>
        <View style={{ minHeight: 50, justifyContent: "center" }} pointerEvents="none">
          {tip && (
          <RNAnimated.Text
            testID="log-tip"
            accessibilityLiveRegion="polite"
            numberOfLines={2}
            style={{
              opacity: tipFade,
              fontFamily: fonts.medium,
              fontSize: 14,
              lineHeight: 20,
              textAlign: "center",
              color: sky.text,
              marginHorizontal: 24,
              marginTop: 0,
              textShadowColor: "rgba(4,6,14,0.8)",
              textShadowRadius: 6,
            }}
          >
            {STATE_META[tip.state].label} · {tip.text}
          </RNAnimated.Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open today’s entries"
          onPress={() => router.push("/today")}
          hitSlop={8}
          style={scene.footer}
        >
          <Text style={[scene.text, scene.count, lit, { opacity: 0.78 }]}>{count}</Text>
          <Feather name="chevron-right" size={15} color={sky.text} style={{ opacity: 0.78 }} />
        </Pressable>
        <IceFireEffect ref={fx} />
        {sheet}
      </View>
    );
  }

  return (
    <View
      testID="quick-log-screen"
      style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <View style={{ marginHorizontal: 20 }}>
          <Masthead large beside={<SkyBadge color={colors.onSurfaceSecondary} />} />
          <Text
            style={{
              fontFamily: fonts.medium,
              fontSize: 14,
              color: colors.onSurfaceTertiary,
              marginTop: 18,
              marginBottom: 6,
            }}
          >
            {dateLine}
          </Text>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: fonts.semibold,
              fontSize: Math.min(34, size * 0.09),
              letterSpacing: -0.6,
              color: colors.onSurface,
              paddingBottom: 18,
            }}
          >
            Notice your breath
          </Text>
        </View>
        {pad ? (
          <View style={{ flexGrow: 1, marginHorizontal: 20 }}>
            <BreathPad disabled={!!creating} onLog={logPad} />
          </View>
        ) : (
          <>
            <View
              style={{ flexGrow: 1, flexBasis: advanced ? 200 : 204, maxHeight: 540, marginHorizontal: 20 }}
            >
              <Prism labels disabled={false} onLog={logState} />
            </View>
            {advanced && (
              <SliderBlend disabled={!!creating} onLog={(right) => logState(blendToState(right), right)} />
            )}
          </>
        )}
        <View style={{ minHeight: 50, justifyContent: "center" }} pointerEvents="none">
          {tip && (
          <RNAnimated.Text
            testID="log-tip"
            accessibilityLiveRegion="polite"
            numberOfLines={2}
            style={{
              opacity: tipFade,
              fontFamily: fonts.medium,
              fontSize: 14,
              lineHeight: 20,
              textAlign: "center",
              color: colors.onSurfaceSecondary,
              marginHorizontal: 24,
              marginTop: 0,
            }}
          >
            {STATE_META[tip.state].label} · {tip.text}
          </RNAnimated.Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open today’s entries"
          onPress={() => router.push("/today")}
          style={{ marginHorizontal: 20, marginTop: 20, paddingVertical: 14, gap: 10 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.onSurfaceSecondary }}>
              {count}
            </Text>
            <Feather name="chevron-right" size={16} color={colors.onSurfaceTertiary} />
          </View>
          <View
            style={{
              height: 10,
              borderRadius: 5,
              overflow: "hidden",
              backgroundColor: colors.surfaceTertiary,
              flexDirection: "row",
            }}
          >
            {logs.map((log) => (
              <Animated.View
                entering={reduced ? undefined : FadeInLeft.duration(230)}
                key={log.id}
                style={{ flex: 1, backgroundColor: colors[STATE_META[log.nostril_state].colorKey] }}
              />
            ))}
          </View>
        </Pressable>
      </ScrollView>
      <IceFireEffect ref={fx} />
      {sheet}
    </View>
  );
}

const shadow = {
  textShadowColor: "rgba(4,6,14,0.8)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
};
const scene = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0A0C16", paddingHorizontal: 24 },
  topLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  text: { color: "#F2F4FC", ...shadow },
  date: { fontFamily: fonts.medium, fontSize: 13, color: "rgba(242,244,252,0.75)" },
  title: { fontFamily: fonts.semibold, fontSize: 28, letterSpacing: -0.5, marginBottom: 24 },
  round: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(8,10,20,0.4)",
  },
  buttons: { flex: 1, gap: 12, paddingBottom: 8 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 16 },
  count: { fontFamily: fonts.medium, fontSize: 14, color: "rgba(242,244,252,0.75)" },
});
