// Tips: what the old books say each side is good for. It holds every line that
// can follow a log, drawn from the same list the tooltip, the widget and the
// notification pick from (src/lib/swara.ts), so it cannot drift from them.
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { Glow } from "@/src/components/Glass";
import { ScreenHeader } from "@/src/components/ScreenHeader";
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
      <Svg width={125} height={110} viewBox="0 0 170 150">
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
    if (to === side) return;
    hapticTick();
    setSide(to);
    list.current?.scrollTo({ y: 0, animated: false });
  };

  const info = SWARA[side];
  const ink = colors[STATE_META[side].onColorKey];
  const fill = readable(colors[STATE_META[side].colorKey], ink);
  const card = [styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }];
  const also = alsoSaid(side);

  const lines = (all: MapLine[]) =>
    all.map((l, i) => (
      <View key={l.texts[0]} testID="tips-line" style={[styles.line, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
        {l.texts.map((t) => (
          <Text key={t} testID="tips-text" style={[styles.tip, { color: colors.onSurface }]}>{t}</Text>
        ))}
        <Text style={[styles.source, { color: colors.onSurfaceTertiary }]}>{tied(l.source)}</Text>
        {l.other.map((o) => (
          <View key={o} style={styles.other}>
            <Ionicons name="swap-horizontal" size={13} color={colors.onSurfaceTertiary} style={{ marginTop: 2 }} />
            <Text style={[styles.source, { flex: 1, color: colors.onSurfaceTertiary }]}>{tied(o)}</Text>
          </View>
        ))}
      </View>
    ));

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Glow />
      <ScreenHeader index="05" title="Tips" topInset={insets.top} />

      <View accessibilityRole="tablist" style={[styles.picker, { backgroundColor: colors.surfaceTertiary }]}>
        {SIDES.map((s) => {
          const on = s === side;
          const color = on ? colors[STATE_META[s].onColorKey] : colors.onSurface;
          return (
            <Pressable
              key={s}
              testID={`tips-side-${s}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={STATE_META[s].label + (s === open ? ", open now" : "")}
              onPress={() => pick(s)}
              style={[styles.choice, on && { backgroundColor: fill }]}
            >
              <Mark side={s} size={18} color={on ? color : colors.onSurfaceTertiary} />
              <Text maxFontSizeMultiplier={1.3} style={[styles.choiceText, { color }]}>{STATE_META[s].label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView ref={list} contentContainerStyle={[styles.scroll, { paddingBottom: barSpace + 10 }]} showsVerticalScrollIndicator={false}>
        <View testID="tips-hero" style={[styles.hero, { backgroundColor: fill }]}>
          <Scene side={side} color={ink} />
          <View style={styles.heroTop}>
            <Mark side={side} size={40} color={ink} />
            {side === open && (
              <View style={[styles.now, { borderColor: ink }]}>
                <Text style={[styles.nowText, { color: ink }]}>Open now</Text>
              </View>
            )}
          </View>
          <Text accessibilityRole="header" style={[styles.heroTitle, { color: ink }]}>
            {STATE_META[side].label} · {info.sanskrit}
          </Text>
          <Text style={[styles.heroText, { color: ink }]}>A time for {info.brief.text}.</Text>
        </View>

        <Pressable
          testID="tips-check-link"
          accessibilityRole="button"
          onPress={() => router.push("/learn")}
          style={({ pressed }) => [card, styles.check, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="hand-left-outline" size={18} color={colors.onSurfaceTertiary} />
          <Text style={[styles.checkText, { color: colors.onSurface }]}>Not sure which side? How to check</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
        </Pressable>

        {tipTopics(side).map((topic) => (
          <View key={topic.name} style={card}>
            <View style={styles.cardHead}>
              <Ionicons name={ICONS[topic.name]} size={18} color={colors.onSurfaceTertiary} />
              <Text accessibilityRole="header" style={[styles.cardTitle, { color: colors.onSurface }]}>{topic.name}</Text>
            </View>
            {lines(topic.lines)}
          </View>
        ))}

        {also.length > 0 && (
          <View style={card}>
            <View style={styles.cardHead}>
              <Ionicons name="ellipsis-horizontal-circle-outline" size={18} color={colors.onSurfaceTertiary} />
              <Text accessibilityRole="header" style={[styles.cardTitle, { color: colors.onSurface }]}>Also in the books</Text>
            </View>
            {lines(also)}
          </View>
        )}

        <View style={styles.foot}>
          <Text style={[styles.footText, { color: colors.onSurfaceTertiary }]}>
            The lines after a log come from this list. “In line with” means a book names the kind of thing, not these
            words. The arrows mark where a book puts it on another side. Things to try, not rules, and not medical advice.
          </Text>
          {Object.values(SOURCES).map((s) => (
            <Text key={s.short} style={[styles.footText, { color: colors.onSurfaceTertiary }]}>{s.full}</Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  picker: { flexDirection: "row", marginHorizontal: 20, marginBottom: 14, padding: 4, borderRadius: 26 },
  choice: { flex: 1, height: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  choiceText: { fontFamily: fonts.semibold, fontSize: 15 },
  scroll: { paddingHorizontal: 20 },
  hero: { borderRadius: 24, padding: 20, minHeight: 168, overflow: "hidden", marginBottom: spacing.md },
  scene: { position: "absolute", right: 0, bottom: 4 },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  now: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 4 },
  nowText: { fontFamily: fonts.semibold, fontSize: 13 },
  heroTitle: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  heroText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, marginTop: 4, maxWidth: "62%" },
  card: { borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xs, marginBottom: spacing.md },
  check: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: 14, paddingBottom: 14 },
  checkText: { flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 17, letterSpacing: -0.3 },
  line: { paddingVertical: spacing.md },
  tip: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, marginBottom: 5 },
  source: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  other: { flexDirection: "row", gap: 5, marginTop: 4 },
  foot: { gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.sm },
  footText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
});
