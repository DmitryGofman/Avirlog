// Tips: what the old books say each side is good for. It holds every line that
// can follow a log, drawn from the same list the tooltip, the widget and the
// notification pick from (src/lib/swara.ts), so it cannot drift from them. The
// books stay folded away: touch a line to see its own, or turn them all on.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { Glow } from "@/src/components/Glass";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { SlideTabs } from "@/src/components/Slide";
import { MoonMark, SunMark } from "@/src/components/SplitLog";
import { useTabBarSpace } from "@/src/components/TabBar";
import { useTheme } from "@/src/context/ThemeContext";
import { useLogsChanged } from "@/src/hooks/use-logs-changed";
import { api, todayStr } from "@/src/lib/api";
import { contrast, darken, luminance, MIN_CONTRAST } from "@/src/lib/customTheme";
import { hapticTick } from "@/src/lib/haptics";
import { alsoSaid, MapLine, SWARA, tipTopics } from "@/src/lib/swara";
import { SOURCES } from "@/src/lib/swaraActs";
import { BreathLog, fonts, NostrilState, radius, spacing, STATE_META } from "@/src/theme/theme";
import { storage } from "@/src/utils/storage";

const SOURCES_KEY = "avirlog_tips_sources";

const SIDES: NostrilState[] = ["left", "both", "right"];
const ICONS: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  "Work and making": "hammer-outline",
  "Study, words and music": "book-outline",
  People: "people-outline",
  "Going places": "compass-outline",
  "Money and things": "bag-handle-outline",
  "Body and home": "home-outline",
  "Quiet and spirit": "leaf-outline",
};

function Mark({ side, color, size }: { side: NostrilState; color: string; size: number }) {
  if (side === "left") return <MoonMark color={color} size={size} />;
  if (side === "right") return <SunMark color={color} size={size} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72">
      <Circle cx={36} cy={36} r={24} stroke={color} strokeWidth={7} fill="none" />
    </Svg>
  );
}

/** The side's colour, deepened until light text on it reads easily. */
function readable(fill: string, ink: string): string {
  if (luminance(ink) < luminance(fill)) return fill;
  let deep = fill;
  for (let k = 0.05; k < 0.6 && contrast(deep, ink) < MIN_CONTRAST; k += 0.05) deep = darken(fill, k);
  return deep;
}

/** Keeps "p. 99" on one line. */
const tied = (source: string) => source.replace(/([vp]\.) /g, "$1\u00a0");

/** The Log screen's drawing for the side: waves, peaks, or a still circle. */
function Scene({ side, color }: { side: NostrilState; color: string }) {
  const p = { stroke: color, strokeWidth: 9, strokeLinecap: "round", strokeLinejoin: "round", fill: "none", opacity: 0.22 } as const;
  return (
    <View pointerEvents="none" style={styles.scene}>
      <Svg width={92} height={81} viewBox="0 0 170 150">
        {side === "left" && [52, 88, 124].map((y) => <Path key={y} d={`M6 ${y}q20 -22 40 0t40 0t40 0t40 0`} {...p} />)}
        {side === "right" && <Path d="M6 128l30 -62l24 44l34 -84l30 88l22 -48l20 50" {...p} />}
        {side === "both" && [30, 56].map((r) => <Circle key={r} cx={106} cy={78} r={r} {...p} />)}
      </Svg>
    </View>
  );
}

export default function TipsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const barSpace = useTabBarSpace();
  const router = useRouter();
  const list = useRef<ScrollView>(null);
  const [open, setOpen] = useState<NostrilState | null>(null);
  const [side, setSide] = useState<NostrilState>("left");
  const seen = useRef<string | null>(null);
  const [sources, setSources] = useState(false);
  // Lines whose books were opened one by one.
  const [touched, setTouched] = useState<string[]>([]);
  useEffect(() => {
    storage.getItem<boolean>(SOURCES_KEY, false).then((v) => setSources(v === true)).catch(() => {});
  }, []);
  const toggleSources = () => {
    hapticTick();
    setSources(!sources);
    setTouched([]);
    storage.setItem(SOURCES_KEY, !sources).catch(() => {});
  };
  const touch = (key: string) => setTouched((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key]));

  // Follow the side that is open now, but only when a new log says so: a side
  // picked here by hand stays until then.
  const load = useCallback(async () => {
    const logs = await api<BreathLog[]>(`/logs?date=${todayStr()}`).catch(() => null);
    if (!logs) return;
    const last = logs.reduce<BreathLog | null>((a, b) => (a && Date.parse(a.created_at) > Date.parse(b.created_at) ? a : b), null);
    setOpen(last?.nostril_state ?? null);
    if (last && last.id !== seen.current) setSide(last.nostril_state);
    seen.current = last?.id ?? null;
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useLogsChanged(load);

  const pick = (to: NostrilState) => {
    setSide(to);
    setTouched([]);
    list.current?.scrollTo({ y: 0, animated: false });
  };

  const info = SWARA[side];
  const inkOf = (s: NostrilState) => colors[STATE_META[s].onColorKey];
  const fillOf = (s: NostrilState) => readable(colors[STATE_META[s].colorKey], inkOf(s));
  const ink = inkOf(side);
  const card = [styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }];
  const also = alsoSaid(side);

  const lines = (all: MapLine[]) =>
    all.map((l, i) => {
      const key = l.texts[0];
      // With all of them on, a touch has nothing to open.
      const shown = sources || touched.includes(key);
      return (
        <Pressable
          key={key}
          testID="tips-line"
          accessibilityRole="button"
          accessibilityState={{ expanded: shown }}
          accessibilityHint={sources ? undefined : "Shows which book says so"}
          disabled={sources}
          onPress={() => touch(key)}
          style={({ pressed }) => [i > 0 && [styles.rule, { borderTopColor: colors.border }], { opacity: pressed ? 0.6 : 1 }]}
        >
          {l.texts.map((t, k) => (
            <View key={t} style={[styles.row, k > 0 && (shown ? styles.close : [styles.rule, { borderTopColor: colors.border }])]}>
              <Text testID="tips-text" style={[styles.tip, { color: colors.onSurface }]}>{t}</Text>
              {!shown && l.other.length > 0 && (
                <Ionicons name="swap-horizontal" size={14} color={colors.onSurfaceTertiary} accessibilityLabel="Books differ" />
              )}
            </View>
          ))}
          {shown && (
            <View testID="tips-source" style={styles.sources}>
              <Text style={[styles.source, { color: colors.onSurfaceTertiary }]}>{tied(l.source)}</Text>
              {l.other.map((o) => (
                <View key={o} style={styles.other}>
                  <Ionicons name="swap-horizontal" size={13} color={colors.onSurfaceTertiary} style={{ marginTop: 2 }} />
                  <Text style={[styles.source, { flex: 1, color: colors.onSurfaceTertiary }]}>{tied(o)}</Text>
                </View>
              ))}
            </View>
          )}
        </Pressable>
      );
    });

  const topic = (name: string, icon: React.ComponentProps<typeof Ionicons>["name"], all: MapLine[]) => (
    <View key={name}>
      <View style={styles.topicHead}>
        <Ionicons name={icon} size={15} color={colors.onSurfaceTertiary} />
        <Text accessibilityRole="header" style={[styles.topicName, { color: colors.onSurfaceTertiary }]}>{name}</Text>
      </View>
      <View style={card}>{lines(all)}</View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Glow />
      <ScreenHeader index="05" title="Tips" topInset={insets.top} />

      <SlideTabs
        items={SIDES.map((s) => ({
          value: s,
          label: STATE_META[s].label,
          testID: `tips-side-${s}`,
          says: STATE_META[s].label + (s === open ? ", open now" : ""),
          icon: (color: string) => <Mark side={s} size={18} color={color} />,
          fill: fillOf(s),
          ink: inkOf(s),
        }))}
        value={side}
        onChange={pick}
        style={{ marginHorizontal: 20, marginBottom: 14 }}
      />

      <ScrollView ref={list} contentContainerStyle={[styles.scroll, { paddingBottom: barSpace + 10 }]} showsVerticalScrollIndicator={false}>
        <View testID="tips-hero" style={[styles.hero, { backgroundColor: fillOf(side) }]}>
          <Scene side={side} color={ink} />
          <Mark side={side} size={30} color={ink} />
          <View style={{ flex: 1 }}>
            <View style={styles.heroTop}>
              <Text accessibilityRole="header" style={[styles.heroTitle, { color: ink }]}>
                {STATE_META[side].label} · {info.sanskrit}
              </Text>
              {side === open && (
                <View style={[styles.now, { borderColor: ink }]}>
                  <Text style={[styles.nowText, { color: ink }]}>Open now</Text>
                </View>
              )}
            </View>
            <Text style={[styles.heroText, { color: ink }]}>A time for {info.brief.text}.</Text>
          </View>
        </View>

        <View style={styles.tools}>
          <Pressable
            testID="tips-check-link"
            accessibilityRole="button"
            onPress={() => router.push("/learn")}
            hitSlop={6}
            style={({ pressed }) => [styles.tool, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Ionicons name="hand-left-outline" size={16} color={colors.onSurfaceSecondary} />
            <Text style={[styles.toolText, { color: colors.onSurfaceSecondary }]}>Check your side</Text>
          </Pressable>
          <Pressable
            testID="tips-sources"
            accessibilityRole="switch"
            accessibilityState={{ checked: sources }}
            accessibilityLabel="Sources"
            onPress={toggleSources}
            hitSlop={6}
            style={[styles.tool, styles.chip, { borderColor: sources ? colors.surfaceInverse : colors.border, backgroundColor: sources ? colors.surfaceInverse : "transparent" }]}
          >
            <Ionicons name={sources ? "book" : "book-outline"} size={15} color={sources ? colors.onSurfaceInverse : colors.onSurfaceSecondary} />
            <Text style={[styles.toolText, { color: sources ? colors.onSurfaceInverse : colors.onSurfaceSecondary }]}>Sources</Text>
          </Pressable>
        </View>

        {tipTopics(side).map((t) => topic(t.name, ICONS[t.name], t.lines))}
        {also.length > 0 && topic("Also in the books", "ellipsis-horizontal-circle-outline", also)}

        <View style={styles.foot}>
          <Text style={[styles.footText, { color: colors.onSurfaceTertiary }]}>
            The lines after a log come from this list. {sources ? "" : "Touch one to see which book says so. "}“In line with”
            means a book names the kind of thing, not these words. The arrows mark where a book puts it on another side.
            Things to try, not rules, and not medical advice.
          </Text>
          {sources && Object.values(SOURCES).map((s) => (
            <Text key={s.short} style={[styles.footText, { color: colors.onSurfaceTertiary }]}>{s.full}</Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 20 },
  hero: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, overflow: "hidden" },
  scene: { position: "absolute", right: -4, bottom: -6 },
  heroTop: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 10 },
  now: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
  nowText: { fontFamily: fonts.semibold, fontSize: 12 },
  heroTitle: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  heroText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, marginTop: 1, paddingRight: 58 },
  tools: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.md },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 34 },
  chip: { borderWidth: 1, borderRadius: 17, paddingHorizontal: 12 },
  toolText: { fontFamily: fonts.medium, fontSize: 14 },
  topicHead: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.lg, marginBottom: 6, paddingHorizontal: 4 },
  topicName: { fontFamily: fonts.semibold, fontSize: 13 },
  card: { borderRadius: radius.md, borderWidth: 1, paddingLeft: 14 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingRight: 14 },
  close: { paddingTop: 0 },
  tip: { flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  sources: { paddingRight: 14, paddingBottom: 10, marginTop: -6 },
  source: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  other: { flexDirection: "row", gap: 5, marginTop: 2 },
  foot: { gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.lg },
  footText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
});
