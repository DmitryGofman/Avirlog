import { useFocusEffect, useRouter } from "expo-router";
import Animated, { FadeInLeft, useReducedMotion } from "react-native-reanimated";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated as RNAnimated, Pressable, StyleSheet, StyleProp, Text, TextStyle, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { BreathPad, BreathPadLog } from "@/src/components/BreathPad";
import { LivingSky, useSkyPalette } from "@/src/components/LivingSky";
import { IceFireEffect, IceFireEffectHandle } from "@/src/components/IceFireEffect";
import { SkyBadge } from "@/src/components/SkyLine";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
import { Flags } from "@/src/components/Flags";
import { SplitLog } from "@/src/components/SplitLog";
import { hapticFailed, hapticLogged, hapticPress } from "@/src/lib/haptics";
import { LogForm, LogFormPayload } from "@/src/components/LogForm";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import { api, todayStr } from "@/src/lib/api";
import { blendToState } from "@/src/lib/blend";
import { afterLog, ReminderConfig } from "@/src/lib/notifications";
import { setWidgetAdvanced } from "@/src/lib/widgetBridge";
import { lighten } from "@/src/lib/customTheme";
import { sinceText } from "@/src/lib/since";
import { INK_DARK, inkOn } from "@/src/lib/skins";
import { pickMessage, SWARA } from "@/src/lib/swara";
import { BreathLog, fonts, NostrilState, STATE_META } from "@/src/theme/theme";

export default function QuickLogScreen() {
  const reduced = useReducedMotion();
  const { colors, skin, look } = useTheme();
  const sky = useSkyPalette();
  const prefs = useDevicePrefs();
  const fx = useRef<IceFireEffectHandle>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  // What the line under the controls says for a while after a log: a suggestion
  // for that side (or just "Logged"), with Undo beside it.
  const [tip, setTip] = useState<{ state: NostrilState; text: string; id: string } | null>(null);
  const tipFade = useRef(new RNAnimated.Value(0)).current;
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTip = useCallback(
    (state: NostrilState, id: string, suggest: boolean) => {
      if (tipTimer.current) clearTimeout(tipTimer.current);
      setTip({ state, id, text: suggest ? pickMessage(state) : "" });
      tipFade.setValue(0);
      RNAnimated.timing(tipFade, { toValue: 1, duration: 350, useNativeDriver: true }).start();
      tipTimer.current = setTimeout(() => {
        RNAnimated.timing(tipFade, { toValue: 0, duration: 600, useNativeDriver: true }).start(({ finished }) => {
          if (finished) setTip(null);
        });
      }, 9000);
    },
    [tipFade],
  );
  useEffect(() => () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
  }, []);
  const [logs, setLogs] = useState<BreathLog[]>([]);
  const [date, setDate] = useState(new Date());
  const [head, setHead] = useState(120);
  const [dragging, setDragging] = useState(false);
  const { height } = useWindowDimensions();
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
      } else {
        // A quiet line at the bottom; it fades on its own.
        showTip(state, log.id, prefs.suggest_activity);
      }
    } catch (e: any) {
      hapticFailed();
      showToast(e.message ?? "Could not save log", "error");
    } finally {
      setCreating(null);
    }
  };

  const undo = async () => {
    if (!tip) return;
    const { id } = tip;
    if (tipTimer.current) clearTimeout(tipTimer.current);
    setTip(null);
    hapticPress();
    try {
      await api(`/logs/${id}`, { method: "DELETE" });
      setLogs((prev) => prev.filter((row) => row.id !== id));
    } catch (e: any) {
      hapticFailed();
      showToast(e.message ?? "Could not undo", "error");
    }
  };

  // Tap or Pull (or the breath pad, for whoever chose it): the same choice as
  // Settings → Advanced logging, one press away.
  const chooseMode = (next: boolean) => {
    if (next === advanced) return;
    hapticPress();
    setAdvanced(next);
    setWidgetAdvanced(next);
    api("/settings", { method: "PUT", body: { advanced_logging: next } }).catch(() => {
      setAdvanced(!next);
      setWidgetAdvanced(!next);
      showToast("Could not save settings", "error");
    });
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

  const split = skin === "split";
  // Text over the picture: the sky's own on Flags, whatever reads on the left
  // field on Split, the theme's on the plain page the breath pad uses there.
  const plain = split && pad;
  const ink = !split ? sky.text : plain ? colors.onSurface : inkOn(look.split.left);
  const shaded = !plain && !(split && ink === INK_DARK);
  const over = [{ color: ink }, shaded && shadow];
  // On all but the shortest phones, Flags leaves a strip of open sky between
  // the heading and the rod: that is where the moon crosses.
  const tall = !split && height >= 740;
  const title = pad ? "How open is each?" : !advanced ? "Which side is open?" : dragging ? "Let go to log" : split ? "Drag to balance" : "Pull a flag down";
  const last = logs.length ? logs[logs.length - 1] : null;

  const header = (
    <View style={split ? scene.headSplit : undefined} onLayout={(e) => setHead(e.nativeEvent.layout.height)} pointerEvents="box-none">
      <View style={scene.topLine}>
        <Text style={[scene.date, over]} numberOfLines={1} adjustsFontSizeToFit>
          {dateLine}
        </Text>
        <View accessibilityRole="tablist" style={[scene.mode, plain && { backgroundColor: colors.surfaceTertiary }]}>
          {([false, true] as const).map((value) => {
            const on = advanced === value;
            const name = !value ? "Tap" : advancedStyle === "pad" ? "Pad" : "Pull";
            return (
              <Pressable
                key={name}
                testID={`log-mode-${name.toLowerCase()}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={name}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => chooseMode(value)}
                style={[scene.modeItem, on && scene.modeOn]}
              >
                <Text style={[scene.modeText, { color: on ? INK_DARK : plain ? colors.onSurface : "#FFFFFF" }]}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          testID="log-learn-button"
          accessibilityRole="button"
          accessibilityLabel="Breath guide"
          hitSlop={6}
          onPress={() => router.push("/learn")}
          style={[scene.round, plain && { backgroundColor: colors.surfaceTertiary }]}
        >
          <Feather name="book-open" size={17} color={plain ? colors.onSurface : "#FFFFFF"} />
        </Pressable>
      </View>
      <View style={scene.titleLine}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[scene.title, over]}>
          {title}
        </Text>
        <SkyBadge color={ink} shadow={shaded} />
      </View>
    </View>
  );

  // Under the controls: how long this side has been open, or the suggestion
  // that follows a log, with Undo.
  const status = (color: string, withShadow: boolean) => {
    const text = [{ color }, withShadow && shadow];
    return tip ? (
      <RNAnimated.View style={[scene.status, { opacity: tipFade }]}>
        <Text testID="log-tip" accessibilityLiveRegion="polite" numberOfLines={3} style={[scene.tip, text]}>
          <Text style={{ fontFamily: fonts.semibold }}>Logged {STATE_META[tip.state].label}</Text>
          {tip.text ? `. ${tip.text}` : ""}
        </Text>
        <Pressable
          testID="log-undo"
          accessibilityRole="button"
          accessibilityLabel="Undo this log"
          onPress={undo}
          style={[scene.undo, { backgroundColor: withShadow ? "#F3F5F7" : colors.surfaceInverse }]}
        >
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: withShadow ? "#2B303B" : colors.onSurfaceInverse }}>Undo</Text>
        </Pressable>
      </RNAnimated.View>
    ) : (
      <View style={scene.status}>
        <Since logs={logs} style={[scene.since, text]} />
      </View>
    );
  };

  const today = (color: string, withShadow: boolean, track: string) => (
    <Pressable
      testID="log-today"
      accessibilityRole="button"
      accessibilityLabel={`${count}. Open today’s entries`}
      onPress={() => router.push("/today")}
      hitSlop={8}
      style={scene.today}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[scene.count, { color }, withShadow && shadow]}>{count}</Text>
        <Feather name="chevron-right" size={16} color={color} />
      </View>
      <View style={[scene.ribbon, { backgroundColor: track }]}>
        {logs.map((log) => (
          <Animated.View
            entering={reduced ? undefined : FadeInLeft.duration(230)}
            key={log.id}
            style={{
              flex: 1,
              backgroundColor: split ? look.split[log.nostril_state] : lighten(look.flags[log.nostril_state].top, 0.18),
            }}
          />
        ))}
      </View>
    </Pressable>
  );

  // Split: two fields and the wave between them, with a plain strip below.
  if (split) {
    return (
      <View testID="quick-log-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
        <View style={{ flex: 1 }}>
          {pad ? (
            <View style={{ flex: 1, paddingTop: insets.top + 12 + head, paddingHorizontal: 24 }}>
              <BreathPad disabled={!!creating} onLog={logPad} />
            </View>
          ) : (
            <SplitLog
              pull={advanced}
              stacked={prefs.split_stacked}
              open={last?.nostril_state ?? null}
              headroom={insets.top + 12 + head}
              onLog={logState}
              onLogBlend={(r) => logState(blendToState(r), r)}
              onDragging={setDragging}
            />
          )}
          <View pointerEvents="box-none" style={[scene.overlay, { paddingTop: insets.top + 12 }]}>
            {header}
          </View>
        </View>
        <View style={{ paddingHorizontal: 24, paddingTop: 4 }}>
          {status(colors.onSurface, false)}
          {today(colors.onSurfaceSecondary, false, colors.surfaceTertiary)}
        </View>
        <IceFireEffect ref={fx} />
        {sheet}
      </View>
    );
  }

  // Flags: the valley on your real clock, with the cloth flags as the buttons.
  // The chrome goes light over the scene whatever the theme.
  return (
    <View testID="quick-log-screen" style={[scene.root, { paddingTop: insets.top + 12 }]}>
      <LivingSky moonY={tall ? insets.top + 12 + head + 41 : undefined} moon={tall} />
      {header}
      <View style={[scene.buttons, { marginTop: tall ? 78 : 16 }]}>
        {pad ? (
          <BreathPad disabled={!!creating} onScene onLog={logPad} />
        ) : (
          <Flags pull={advanced} disabled={advanced && !!creating} onLog={logState} onLogBlend={(r) => logState(blendToState(r), r)} />
        )}
      </View>
      {status(sky.text, true)}
      {today(sky.text, true, "rgba(255,255,255,0.18)")}
      <IceFireEffect ref={fx} />
      {sheet}
    </View>
  );
}

// "Right for 2 h 5 min": the side logged last, and since when it has been that.
function Since({ logs, style }: { logs: BreathLog[]; style: StyleProp<TextStyle> }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);
  return (
    <Text testID="log-since" numberOfLines={1} style={style}>
      {sinceText(logs, Date.now())}
    </Text>
  );
}

const shadow = {
  textShadowColor: "rgba(4,6,14,0.8)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 6,
};
const scene = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0A0C16", paddingHorizontal: 24 },
  overlay: { position: "absolute", left: 0, right: 0, top: 0, paddingHorizontal: 24 },
  headSplit: { paddingBottom: 8 },
  topLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  date: { flex: 1, fontFamily: fonts.medium, fontSize: 14 },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  title: { flex: 1, fontFamily: fonts.semibold, fontSize: 22, lineHeight: 30, letterSpacing: -0.5 },
  mode: { flexDirection: "row", height: 38, width: 116, borderRadius: 19, padding: 3, backgroundColor: "rgba(18,23,32,0.5)" },
  modeItem: { flex: 1, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  modeOn: { backgroundColor: "#FFFFFF" },
  modeText: { fontFamily: fonts.semibold, fontSize: 14 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(18,23,32,0.5)" },
  buttons: { flex: 1 },
  status: { height: 64, flexDirection: "row", alignItems: "center", gap: 12 },
  tip: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  since: { flex: 1, fontFamily: fonts.semibold, fontSize: 18 },
  undo: { height: 44, borderRadius: 22, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  today: { gap: 8, paddingBottom: 14 },
  count: { fontFamily: fonts.medium, fontSize: 14 },
  ribbon: { height: 10, borderRadius: 5, overflow: "hidden", flexDirection: "row", gap: 1 },
});
