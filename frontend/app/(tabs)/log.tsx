import { useFocusEffect, useRouter } from "expo-router";
import Animated, { FadeInLeft, useReducedMotion } from "react-native-reanimated";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated as RNAnimated, Pressable, StyleSheet, StyleProp, Text, TextStyle, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { LivingSky, useSkyPalette } from "@/src/components/LivingSky";
import { IceFireEffect, IceFireEffectHandle } from "@/src/components/IceFireEffect";
import { useTabBarSpace } from "@/src/components/TabBar";
import { SkyBadge } from "@/src/components/SkyLine";
import { useDevicePrefs } from "@/src/lib/devicePrefs";
import { Flags } from "@/src/components/Flags";
import { SplitLog } from "@/src/components/SplitLog";
import { hapticFailed, hapticLogged, hapticPress } from "@/src/lib/haptics";
import { LogForm, LogFormPayload } from "@/src/components/LogForm";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { GlassFill, Glow } from "@/src/components/Glass";
import { useLogsChanged } from "@/src/hooks/use-logs-changed";
import { useTheme } from "@/src/context/ThemeContext";
import { api, daysAgoStr, todayStr } from "@/src/lib/api";
import { blendToState, type SidesLog } from "@/src/lib/blend";
import { afterLog, ReminderConfig } from "@/src/lib/notifications";
import { setWidgetAdvanced } from "@/src/lib/widgetBridge";
import { lighten } from "@/src/lib/customTheme";
import { settle } from "@/src/lib/insightsStats";
import { sinceText } from "@/src/lib/since";
import { INK_DARK, inkOn } from "@/src/lib/skins";
import { pickTip, SWARA, tipSource } from "@/src/lib/swara";
import { BreathLog, fonts, NostrilState, STATE_META } from "@/src/theme/theme";

export default function QuickLogScreen() {
  const reduced = useReducedMotion();
  const { colors, skin, look, glass, mode } = useTheme();
  const sky = useSkyPalette();
  const prefs = useDevicePrefs();
  const fx = useRef<IceFireEffectHandle>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  // What the line under the controls says for a while after a log: a suggestion
  // for that side and the book it comes from (or just "Logged"), with Undo.
  const [tip, setTip] = useState<{ state: NostrilState; text: string; source: string; id: string } | null>(null);
  const tipFade = useRef(new RNAnimated.Value(0)).current;
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTip = useCallback(
    (state: NostrilState, id: string, suggest: boolean) => {
      if (tipTimer.current) clearTimeout(tipTimer.current);
      const next = suggest ? pickTip(state) : null;
      setTip({ state, id, text: next?.text ?? "", source: next ? tipSource(next, state) : "" });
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
  const [panelHeight, setPanelHeight] = useState(120);
  const [dragging, setDragging] = useState(false);
  const { width, height } = useWindowDimensions();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const barSpace = useTabBarSpace();
  const router = useRouter();
  const [creating, setCreating] = useState<NostrilState | null>(null);
  const [activeLog, setActiveLog] = useState<BreathLog | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [moodJournaling, setMoodJournaling] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [advancedStyle, setAdvancedStyle] = useState<"blend" | "pad">("blend");
  const [guidance, setGuidance] = useState("");
  // The side open before today's first log: the widget keeps it past midnight,
  // so this screen does too.
  const [before, setBefore] = useState<NostrilState | null>(null);
  // The latest request wins: quick taps must not end on an older answer.
  const turn = useRef(0);
  const loadLogs = useCallback(() => {
    const mine = ++turn.current;
    const day = todayStr();
    setDate(new Date());
    api<BreathLog[]>(`/logs?start=${daysAgoStr(6)}&end=${day}`)
      .then((rows) => {
        if (mine !== turn.current) return;
        const sorted = [...rows].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
        setLogs(sorted.filter((row) => row.local_date === day));
        setBefore(sorted.filter((row) => row.local_date !== day).pop()?.nostril_state ?? null);
      })
      .catch(() => {
        if (mine === turn.current) showToast("Could not load today’s entries", "error");
      });
  }, [showToast]);
  useFocusEffect(
    useCallback(() => {
      let day = todayStr();
      loadLogs();
      const timer = setInterval(() => {
        if (day === todayStr()) return;
        day = todayStr();
        loadLogs();
      }, 30000);
      return () => {
        turn.current++;
        clearInterval(timer);
      };
    }, [loadLogs]),
  );
  // Logs made on the widget, the card or the watch arrive while this is open.
  useLogsChanged(loadLogs, () => {
    turn.current++;
  });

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
          // each-side form has no home-screen equivalent.
          setWidgetAdvanced(s.advanced_logging ?? false);
        })
        .catch(() => {});
    }, []),
  );

  const logState = async (
    state: NostrilState,
    blend?: number,
    // Logs of each side by itself carry how open each nostril is, on top of the balance.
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
        const next = pickTip(state);
        setGuidance(`${next.text} ${tipSource(next, state)}`);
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

  // Tap or Pull: the same choice as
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

  const logSides = (p: SidesLog) =>
    logState(blendToState(p.blend), p.blend, { left_open: p.left_open, right_open: p.right_open });
  // Each side by itself, rather than a balance that adds up to 100.
  const free = advanced && advancedStyle === "pad";
  const dateLine = `${date.toLocaleDateString(undefined, { weekday: "long" })}, ${date.toLocaleDateString(
    undefined,
    { day: "numeric", month: "long" },
  )}`;
  // Every tap is kept, but taps within a minute are one reading, as in Today:
  // the last one takes the place of the one before it.
  const counted = settle(logs).logs;
  const count = `${counted.length} ${counted.length === 1 ? "log" : "logs"} today`;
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
  // field on Split.
  const ink = !split ? sky.text : inkOn(look.split.left);
  const shaded = !(split && ink === INK_DARK);
  const over = [{ color: ink }, shaded && shadow];
  // On all but the shortest phones, Flags leaves a strip of open sky between
  // the heading and the rod: that is where the moon crosses.
  const tall = !split && height >= 740;
  const title = !advanced ? "Which side is open?" : dragging ? "Let go to log" : free ? "How open is each?" : split ? "Drag to balance" : "Pull a flag down";
  const open = logs.length ? logs[logs.length - 1].nostril_state : before;

  const header = (
    <View style={split ? scene.headSplit : undefined} onLayout={(e) => setHead(e.nativeEvent.layout.height)} pointerEvents="box-none">
      <View style={scene.topLine}>
        <Text style={[scene.date, over]} numberOfLines={1} adjustsFontSizeToFit>
          {dateLine}
        </Text>
        <View accessibilityRole="tablist" style={[scene.mode, glass && scene.clear]}>
          {glass && <GlassFill tint="#121720" amount={0.3} dark radius={19} />}
          {([false, true] as const).map((value) => {
            const on = advanced === value;
            const name = value ? "Pull" : "Tap";
            return (
              <Pressable
                key={name}
                testID={`log-mode-${name.toLowerCase()}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={name}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => chooseMode(value)}
                style={[scene.modeItem, on && (glass ? scene.modeGlass : scene.modeOn)]}
              >
                <Text style={[scene.modeText, { color: on && !glass ? INK_DARK : "#FFFFFF" }]}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          testID="log-learn-button"
          accessibilityRole="button"
          accessibilityLabel="Notes on the breath"
          hitSlop={6}
          onPress={() => router.push("/learn")}
          style={[scene.round, glass && scene.clear]}
        >
          {glass && <GlassFill tint="#121720" amount={0.3} dark radius={19} />}
          <Feather name="book-open" size={17} color="#FFFFFF" />
        </Pressable>
      </View>
      <View style={scene.titleLine}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[scene.title, width < 385 && { fontSize: width < 350 ? 16 : 20 }, over]}>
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
        <Pressable
          testID="log-tip-open"
          accessibilityHint="Opens the Tips tab"
          accessibilityLiveRegion="polite"
          onPress={() => router.push("/tips")}
          style={{ flex: 1 }}
        >
          <Text testID="log-tip" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[scene.tip, text]}>
            <Text style={{ fontFamily: fonts.semibold }}>Logged {STATE_META[tip.state].label}</Text>
            {tip.text ? `. ${tip.text}` : ""}
          </Text>
          {!!tip.source && (
            <Text testID="log-tip-source" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[scene.tipSource, text]}>
              {tip.source}
            </Text>
          )}
        </Pressable>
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
        <Since logs={counted} style={[scene.since, text]} />
      </View>
    );
  };

  const today = (color: string, withShadow: boolean, track: string) => (
    <Pressable
      testID="log-today"
      accessibilityRole="button"
      accessibilityLabel={`${count}. Open today’s entries`}
      onPress={() => router.push({ pathname: "/history", params: { at: Date.now() } })}
      hitSlop={8}
      style={scene.today}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[scene.count, { color }, withShadow && shadow]}>{count}</Text>
        <Feather name="chevron-right" size={16} color={color} />
      </View>
      <View style={[scene.ribbon, { backgroundColor: track }]}>
        {counted.map((log, i) => (
          <Animated.View
            entering={reduced ? undefined : FadeInLeft.duration(230)}
            // By place, so a quick re-tap recolours the last piece.
            key={i}
            style={{
              flex: 1,
              backgroundColor: split ? look.split[log.nostril_state] : lighten(look.flags[log.nostril_state].top, 0.18),
            }}
          />
        ))}
      </View>
    </Pressable>
  );

  // Glass: the same lines on a pane that floats over the picture.
  const panel = (color: string, tint: string, dark: boolean) => (
    <View style={scene.panel} onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}>
      <GlassFill tint={tint} amount={0.5} dark={dark} radius={26} />
      {status(color, false)}
      {today(color, false, dark ? "rgba(255,255,255,0.2)" : "rgba(29,39,51,0.14)")}
    </View>
  );

  // Split in glass: the two fields run behind everything, to the foot.
  if (split && glass) {
    return (
      <View testID="quick-log-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
        <SplitLog
          pull={advanced}
          free={free}
          open={open}
          headroom={insets.top + 12 + head}
          footroom={barSpace + panelHeight}
          onLog={logState}
          onLogBlend={(r) => logState(blendToState(r), r)}
          onLogSides={logSides}
          onDragging={setDragging}
        />
        <View pointerEvents="box-none" style={[scene.overlay, { paddingTop: insets.top + 12 }]}>
          {header}
        </View>
        <View pointerEvents="box-none" style={{ position: "absolute", left: 18, right: 18, bottom: barSpace - 4 }}>
          {panel(colors.onSurface, colors.surface, mode === "dark")}
        </View>
        <IceFireEffect ref={fx} />
        {sheet}
      </View>
    );
  }

  // Split: two fields and the wave between them, with a plain strip below.
  if (split) {
    return (
      <View testID="quick-log-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
        <Glow />
        <View style={{ flex: 1 }}>
          <SplitLog
            pull={advanced}
            free={free}
            open={open}
            headroom={insets.top + 12 + head}
            onLog={logState}
            onLogBlend={(r) => logState(blendToState(r), r)}
            onLogSides={logSides}
            onDragging={setDragging}
          />
          <View pointerEvents="box-none" style={[scene.overlay, { paddingTop: insets.top + 12 }]}>
            {header}
          </View>
        </View>
        <View style={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: barSpace }}>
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
    <View testID="quick-log-screen" style={[scene.root, { paddingTop: insets.top + 12, paddingBottom: barSpace }]}>
      <LivingSky moonY={tall ? insets.top + 12 + head + 41 : undefined} moon={tall} />
      {header}
      <View style={[scene.buttons, { marginTop: tall ? 78 : 16 }]}>
        <Flags
          pull={advanced}
          free={free}
          disabled={advanced && !!creating}
          onLog={logState}
          onLogBlend={(r) => logState(blendToState(r), r)}
          onLogSides={logSides}
        />
      </View>
      {glass ? (
        <View style={{ marginHorizontal: -6, marginTop: 10 }}>{panel("#FFFFFF", "#10131F", true)}</View>
      ) : (
        <>
          {status(sky.text, true)}
          {today(sky.text, true, "rgba(255,255,255,0.18)")}
        </>
      )}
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
  modeGlass: { backgroundColor: "rgba(255,255,255,0.28)" },
  clear: { backgroundColor: "transparent" },
  panel: { borderRadius: 26, paddingHorizontal: 18, paddingBottom: 12 },
  modeText: { fontFamily: fonts.semibold, fontSize: 14 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(18,23,32,0.5)" },
  buttons: { flex: 1 },
  status: { height: 76, flexDirection: "row", alignItems: "center", gap: 12 },
  tip: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  tipSource: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, marginTop: 1 },
  since: { flex: 1, fontFamily: fonts.semibold, fontSize: 18 },
  undo: { height: 44, borderRadius: 22, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  today: { gap: 8, paddingBottom: 4 },
  count: { fontFamily: fonts.medium, fontSize: 14 },
  ribbon: { height: 10, borderRadius: 5, overflow: "hidden", flexDirection: "row", gap: 1 },
});
