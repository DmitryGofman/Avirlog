// The drawings of the Theory screen. Each one says in its caption what it is
// drawn from, and never shows a claim as firmer than src/lib/research.ts does.
import React, { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { MoonMark, SunMark } from "@/src/components/SplitLog";
import { useTheme } from "@/src/context/ThemeContext";
import { Topic } from "@/src/lib/research";
import { moonLitPath, moonPhaseFraction } from "@/src/lib/sky";
import { SWARA } from "@/src/lib/swara";
import { lunarDay, sideAfterSunrise, sunriseSide } from "@/src/lib/swaraCalendar";
import { fonts } from "@/src/theme/theme";

function Figure({ label, caption, children }: { label: string; caption: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.figure, { backgroundColor: colors.surface }]}>
      <View accessible accessibilityRole="image" accessibilityLabel={label}>{children}</View>
      <Text style={[styles.caption, { color: colors.onSurfaceTertiary }]}>{caption}</Text>
    </View>
  );
}

function Key({ items }: { items: [string, string][] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.key}>
      {items.map(([color, name]) => (
        <View key={name} style={styles.keyItem}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={[styles.small, { color: colors.onSurfaceSecondary }]}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

/** Two cuts through the nose: one side swollen, the other open, then the swap. */
export function NoseDiagram() {
  const { colors } = useTheme();
  // One passage, drawn for the right-hand side of the picture; `open` 0–1.
  const passage = (dir: 1 | -1, open: number, air: string) => {
    const x = (v: number) => 60 + dir * v;
    const fat = 1.28 - open * 0.75;
    const shelf = (y: number, w: number, h: number) =>
      `M${x(44)} ${y - h * fat}C${x(44 - w * fat)} ${y - h * fat} ${x(44 - w * fat)} ${y + h * fat} ${x(44)} ${y + h * fat}Z`;
    return (
      <>
        <Path d={`M${x(5)} 14C${x(16)} 10 ${x(24)} 22 ${x(30)} 40C${x(42)} 56 ${x(46)} 78 ${x(44)} 96C${x(30)} 104 ${x(14)} 104 ${x(5)} 100Z`} fill={air} />
        <Path d={shelf(50, 24, 6)} fill={colors.onSurfaceTertiary} />
        <Path d={shelf(68, 34, 8)} fill={colors.onSurfaceTertiary} />
        <Path d={shelf(88, 38, 9)} fill={colors.onSurfaceTertiary} />
      </>
    );
  };
  const nose = (leftOpen: number, words: string) => (
    <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
      <Svg width="100%" height={118} viewBox="0 0 120 112">
        {passage(-1, leftOpen, colors.stateLeft)}
        {passage(1, 1 - leftOpen, colors.stateRight)}
        <Path d="M60 10V104" stroke={colors.onSurface} strokeWidth={3} strokeLinecap="round" />
      </Svg>
      <Text style={[styles.label, { color: colors.onSurface }]}>{words}</Text>
    </View>
  );
  return (
    <Figure
      label="Two cuts through the nose. In the first the left side is open and the right is swollen; in the second it is the other way round."
      caption="As in a mirror, simplified. The folds inside the nose (grey) fill with blood on one side and shrink on the other. Hours later they swap."
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        {nose(1, "Left open")}
        {nose(0, "Right open")}
      </View>
    </Figure>
  );
}

/** Average time before the side changes, awake and asleep. */
export function CycleDiagram() {
  const { colors } = useTheme();
  const row = (name: string, hours: number, value: string) => (
    <View style={{ gap: 5 }}>
      <View style={styles.between}>
        <Text style={[styles.label, { color: colors.onSurface }]}>{name}</Text>
        <Text style={[styles.label, { color: colors.onSurface }]}>{value}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 2, height: 18 }}>
        {Array.from({ length: Math.ceil(9 / hours) }, (_, i) => (
          <View
            key={i}
            style={{
              flex: Math.min(hours, 9 - i * hours),
              borderRadius: 4,
              backgroundColor: i % 2 ? colors.stateRight : colors.stateLeft,
            }}
          />
        ))}
      </View>
    </View>
  );
  return (
    <Figure
      label="In nine hours the side changes about every two hours awake and about every four and a half hours asleep."
      caption="Nine hours, drawn from the averages of 33 people (Kahana-Zweig, 2016). Real cycles are far less even, and yours may be longer or shorter."
    >
      <View style={{ gap: 14 }}>
        {row("Awake", 2, "changes after about 2 h")}
        {row("Asleep", 4.5, "after about 4.5 h")}
      </View>
      <Key items={[[colors.stateLeft, "Left"], [colors.stateRight, "Right"]]} />
    </Figure>
  );
}

/** Half a minute of ordinary breathing over half a minute of slow breathing. */
export function SlowDiagram() {
  const { colors } = useTheme();
  const wave = (breaths: number) => {
    let d = "";
    for (let x = 0; x <= 300; x += 2) d += `${x ? "L" : "M"}${x} ${(24 - 18 * Math.sin((x / 300) * breaths * 2 * Math.PI)).toFixed(1)}`;
    return d;
  };
  const row = (name: string, breaths: number, color: string) => (
    <View style={{ gap: 2 }}>
      <Text style={[styles.label, { color: colors.onSurface }]}>{name}</Text>
      <Svg width="100%" height={48} viewBox="0 0 300 48" preserveAspectRatio="none">
        <Path d={wave(breaths)} stroke={color} strokeWidth={2.5} fill="none" />
      </Svg>
    </View>
  );
  return (
    <Figure
      label="Thirty seconds of breathing: about seven breaths at an ordinary pace, three at a slow one."
      caption="Thirty seconds of each. At around six breaths a minute the heart speeds up and slows down with the breath the most. That works through either nostril."
    >
      <View style={{ gap: 10 }}>
        {row("Ordinary, about 14 a minute", 7, colors.onSurfaceTertiary)}
        {row("Slow, about 6 a minute", 3, colors.stateLeft)}
      </View>
    </Figure>
  );
}

/** What was found to follow the breath, step by step. */
export function BrainDiagram() {
  const { colors } = useTheme();
  const steps: [string, string][] = [
    ["Air through the nose", "not the mouth"],
    ["The smell area", "piriform cortex"],
    ["Emotion and memory", "amygdala, hippocampus"],
  ];
  return (
    <Figure
      label="Air through the nose, then the smell area of the brain, then the areas for emotion and memory."
      caption="Rhythms in these areas followed the breath when people breathed through the nose, and much less through the mouth (Zelano, 2016)."
    >
      {steps.map(([name, sub], i) => (
        <View key={name} style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ width: 16, alignItems: "center" }}>
            <View style={[styles.stop, { backgroundColor: colors.stateLeft, opacity: 1 - i * 0.22 }]} />
            {i < 2 ? <View style={{ flex: 1, width: 2, backgroundColor: colors.border }} /> : null}
          </View>
          <View style={{ paddingBottom: i < 2 ? 14 : 0 }}>
            <Text style={[styles.label, { color: colors.onSurface }]}>{name}</Text>
            <Text style={[styles.small, { color: colors.onSurfaceTertiary }]}>{sub}</Text>
          </View>
        </View>
      ))}
    </Figure>
  );
}

/** One mark per listed study: found a difference between the sides, or not. */
export function SideDiagram({ topic }: { topic: Topic }) {
  const { colors } = useTheme();
  const no = topic.papers.filter((p) => p.skeptic).length;
  const yes = topic.papers.length - no;
  const row = (name: string, n: number, full: boolean) => (
    <View style={styles.between}>
      <Text style={[styles.label, { color: colors.onSurface, flex: 1 }]}>{name}</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {Array.from({ length: n }, (_, i) => (
          <View key={i} style={[styles.study, { borderColor: colors.onSurface, backgroundColor: full ? colors.onSurface : "transparent" }]} />
        ))}
      </View>
      <Text style={[styles.label, { color: colors.onSurface, width: 18, textAlign: "right" }]}>{n}</Text>
    </View>
  );
  return (
    <Figure
      label={`Of the ${topic.papers.length} studies listed here, ${yes} report a difference between the sides and ${no} do not.`}
      caption="One mark for each study listed below. A count, not a verdict: the studies differ in size and quality."
    >
      <View style={{ gap: 10 }}>
        {row("The side made a difference", yes, true)}
        {row("It did not, or slow breathing explained it", no, false)}
      </View>
    </Figure>
  );
}

/** The old text's own timetable, by the moon, with today marked. */
export function SunriseTable({ now = new Date() }: { now?: Date }) {
  const { colors } = useTheme();
  const today = lunarDay(moonPhaseFraction(now));
  const side = sunriseSide(today);
  const half = (from: number, name: string) => (
    <View style={{ gap: 5 }}>
      <Text style={[styles.label, { color: colors.onSurface }]}>{name}</Text>
      <View style={{ flexDirection: "row", gap: 2 }}>
        {Array.from({ length: 15 }, (_, i) => {
          const day = from + i;
          const s = sunriseSide(day);
          const on = day === today;
          return (
            <View key={day} style={{ flex: 1, alignItems: "center", gap: 3 }}>
              <Svg width="100%" height={16} viewBox="0 0 16 16">
                <Circle cx={8} cy={8} r={6.5} fill="#2A2D3A" stroke="#8A8FA3" strokeWidth={1} />
                <Path d={moonLitPath(8, 8, 6.5, (day + 0.5) / 30)} fill="#F1ECD8" />
              </Svg>
              <View
                style={{
                  width: "100%",
                  height: 26,
                  borderRadius: 4,
                  borderWidth: on ? 2 : 0,
                  borderColor: colors.onSurface,
                  backgroundColor: s === "left" ? colors.stateLeft : colors.stateRight,
                }}
              />
              <Text style={[styles.tiny, { color: on ? colors.onSurface : colors.onSurfaceTertiary, fontFamily: on ? fonts.bold : fonts.regular }]}>{i + 1}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
  return (
    <Figure
      label={`The side said to be open at sunrise on each lunar day. Today is lunar day ${(today % 15) + 1}: ${side}.`}
      caption="From the Shiva Svarodaya: which side opens the day at sunrise, for each day of the moon. Then the sides are said to take turns, an hour each. The hour chart follows a pocket book by A. S. Rangacharya (1965). We found no study that tests this timetable, and measured cycles are much less even. A mismatch means nothing is wrong."
    >
      <View style={{ gap: 14 }}>
        {half(0, "New moon to full moon")}
        {half(15, "Full moon to new moon")}
      </View>
      <Key items={[[colors.stateLeft, "Left, moon"], [colors.stateRight, "Right, sun"]]} />
      <Text style={[styles.today, { color: colors.onSurface }]}>
        Today by this table: {side} at sunrise, then an hour each
      </Text>
      <View style={{ flexDirection: "row", gap: 1 }}>
        {Array.from({ length: 24 }, (_, h) => (
          <View key={h} style={{ flex: 1, height: 22, borderRadius: 3, backgroundColor: sideAfterSunrise(today, h) === "left" ? colors.stateLeft : colors.stateRight }} />
        ))}
      </View>
      <View style={[styles.between, { marginTop: 4 }]}>
        {["Sunrise", "12 h later", "24 h"].map((t) => (
          <Text key={t} style={[styles.small, { color: colors.onSurfaceTertiary }]}>{t}</Text>
        ))}
      </View>
    </Figure>
  );
}

/** What the tradition pairs with each side. */
export function PairsTable() {
  const { colors } = useTheme();
  const good = (side: "left" | "right") => SWARA[side].brief.text.replace(/^./, (c) => c.toUpperCase());
  const rows: [string, string, string][] = [
    ["Name", "Ida", "Pingala"],
    ["In the sky", "Moon", "Sun"],
    ["In China", "Yin", "Yang"],
    ["Quality", "Cool, inward", "Warm, outward"],
    ["Good for", good("left"), good("right")],
  ];
  return (
    <Figure
      label="What tradition pairs with the left and right side."
      caption="“Good for” is what most of the old books say. Yin and yang come from China, not from this text; they are set beside it because they describe a similar pair."
    >
      <View style={[styles.pair, { marginBottom: 6 }]}>
        <Text style={styles.pairName} />
        <View style={[styles.pairCell, styles.pairHead]}>
          <MoonMark color={colors.stateLeft} size={20} />
          <Text style={[styles.label, { color: colors.onSurface }]}>Left</Text>
        </View>
        <View style={[styles.pairCell, styles.pairHead]}>
          <SunMark color={colors.stateRight} size={20} />
          <Text style={[styles.label, { color: colors.onSurface }]}>Right</Text>
        </View>
      </View>
      {rows.map(([name, left, right]) => (
        <View key={name} style={[styles.pair, styles.rule, { borderTopColor: colors.border }]}>
          <Text style={[styles.small, styles.pairName, { color: colors.onSurfaceTertiary }]}>{name}</Text>
          <Text style={[styles.small, styles.pairCell, { color: colors.onSurface }]}>{left}</Text>
          <Text style={[styles.small, styles.pairCell, { color: colors.onSurface }]}>{right}</Text>
        </View>
      ))}
    </Figure>
  );
}

/** Welcome pages: an invented day of logs, and it says so. */
export function ExampleDay() {
  const { colors } = useTheme();
  const spans: ["left" | "right" | "both", number][] = [["left", 2.2], ["right", 2.8], ["both", 0.5], ["left", 3.4], ["right", 1.8], ["left", 3.3]];
  const color = { left: colors.stateLeft, right: colors.stateRight, both: colors.stateBoth };
  let x = 0;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="An example day: the side changes five times between 8 in the morning and 10 at night"
      style={[styles.example, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
    >
      <View style={styles.between}>
        <Text style={[styles.label, { color: colors.onSurface }]}>A day of logs</Text>
        <Text style={[styles.small, { color: colors.onSurfaceTertiary }]}>Example</Text>
      </View>
      <Svg width="100%" height={74} viewBox="0 0 280 74" preserveAspectRatio="none">
        <Line x1={0} x2={280} y1={37} y2={37} stroke={colors.border} strokeWidth={1} />
        {spans.map(([s, h], i) => {
          const at = x;
          const w = (h / 14) * 280;
          x += w;
          return s === "both" ? (
            <Rect key={i} x={at + 1} y={26} width={w - 2} height={22} rx={4} fill={color[s]} />
          ) : (
            <Rect key={i} x={at + 1} y={s === "left" ? 4 : 40} width={w - 2} height={30} rx={4} fill={color[s]} />
          );
        })}
      </Svg>
      <View style={styles.between}>
        {["8:00", "15:00", "22:00"].map((t) => (
          <Text key={t} style={[styles.small, { color: colors.onSurfaceTertiary }]}>{t}</Text>
        ))}
      </View>
      <Key items={[[color.left, "Left"], [color.both, "Both"], [color.right, "Right"]]} />
    </View>
  );
}

/** The drawings that belong to a topic. */
export function TopicFigures({ topic }: { topic: Topic }) {
  switch (topic.key) {
    case "cycle":
      return (
        <>
          <NoseDiagram />
          <CycleDiagram />
        </>
      );
    case "slow":
      return <SlowDiagram />;
    case "brain":
      return <BrainDiagram />;
    case "side":
      return <SideDiagram topic={topic} />;
    case "tradition":
      return (
        <>
          <PairsTable />
          <SunriseTable />
        </>
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  figure: { borderRadius: 14, padding: 14, marginTop: 14 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 12 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  tiny: { fontSize: 11 },
  today: { fontFamily: fonts.semibold, fontSize: 15, marginTop: 14, marginBottom: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  key: { flexDirection: "row", gap: 16, marginTop: 12 },
  keyItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  stop: { width: 16, height: 16, borderRadius: 8 },
  study: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  pair: { flexDirection: "row", alignItems: "center", gap: 8 },
  pairName: { width: 76 },
  pairCell: { flex: 1 },
  pairHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  example: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
});
