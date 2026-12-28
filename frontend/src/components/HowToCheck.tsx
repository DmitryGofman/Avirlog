// "How to check which side is open": the two ways from Rangacharya's booklet,
// drawn, then what to try when they do not settle it. The words are in
// src/lib/trueCycle.ts.
import React, { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Ellipse, G, Path, Rect } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { CHECK_LEAD, UNSURE, WAYS } from "@/src/lib/trueCycle";
import { fonts, radius, spacing } from "@/src/theme/theme";

const NOSE =
  "M57 6C56 32 50 44 40 54C25 60 23 81 37 84C46 86 51 80 58 84C65 90 75 90 82 84C89 80 94 86 103 84C117 81 115 60 100 54C90 44 84 32 83 6";

/** The nose from the front, as in a mirror: your left is on the left. */
function Nose({ children }: { children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <>
      <Path d={NOSE} stroke={colors.onSurface} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Ellipse cx={49} cy={75} rx={8} ry={5} fill={colors.onSurface} transform="rotate(-18 49 75)" />
      <Ellipse cx={91} cy={75} rx={8} ry={5} fill={colors.onSurface} transform="rotate(18 91 75)" />
      {children}
    </>
  );
}

/** Air under one nostril. `strong` is the open side. */
function Air({ x, strong, to = 122 }: { x: number; strong: boolean; to?: number }) {
  const { colors } = useTheme();
  return (
    <G stroke={strong ? colors.stateLeft : colors.onSurfaceTertiary} strokeWidth={strong ? 4 : 2.5} strokeLinecap="round" opacity={strong ? 1 : 0.7}>
      {strong ? (
        [-10, 0, 10].map((d) => <Path key={d} d={`M${x + d * 0.6} 91L${x + d} ${to}`} />)
      ) : (
        <Path d={`M${x} 91V${91 + (to - 91) * 0.45}`} strokeDasharray="3 5" />
      )}
    </G>
  );
}

function CloseDrawing() {
  const { colors } = useTheme();
  // A fingertip pressing one side shut, coming in from the outer edge.
  const finger = (side: "left" | "right") => (
    <G transform={side === "left" ? undefined : "translate(140 0) scale(-1 1)"}>
      <Rect x={-30} y={56} width={88} height={28} rx={14} fill={colors.surfaceTertiary} stroke={colors.onSurface} strokeWidth={3} />
      <Rect x={36} y={62} width={16} height={16} rx={7} fill="none" stroke={colors.onSurfaceTertiary} strokeWidth={2} />
    </G>
  );
  const panel = (closed: "left" | "right", head: string, text: string) => (
    <View style={styles.panel}>
      <Svg width="100%" height={136} viewBox="4 0 132 126">
        <Nose>
          {finger(closed)}
          {closed === "right" ? <Air x={48} strong /> : <Air x={92} strong={false} />}
        </Nose>
      </Svg>
      <Text style={[styles.panelHead, { color: colors.onSurface }]}>{head}</Text>
      <Text style={[styles.small, { color: colors.onSurfaceSecondary }]}>{text}</Text>
    </View>
  );
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Two drawings of a nose whose left side is open. With the left side closed, breathing turns hard. With the right side closed, it stays easy."
      style={[styles.figure, styles.panels, { backgroundColor: colors.surface }]}
    >
      {panel("left", "Hard to breathe", "You closed the open side.")}
      {panel("right", "Easy to breathe", "The free side is the open one.")}
    </View>
  );
}

function HandDrawing() {
  const { colors } = useTheme();
  const line = { stroke: colors.onSurface, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const tilt = { stroke: colors.onSurfaceTertiary, strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="The back of a hand held under the nose. The breath from the open side reaches it more strongly. Arrows show the head tilting a little to each side."
      style={[styles.figure, { backgroundColor: colors.surface }]}
    >
      <Svg width="100%" height={176} viewBox="-50 2 216 154">
        <Path d="M14 46C10 34 12 22 20 12M12 20L20 12L23 23" {...tilt} />
        <Path d="M126 46C130 34 128 22 120 12M128 20L120 12L117 23" {...tilt} />
        <Nose />
        <Air x={48} strong to={116} />
        <Air x={92} strong={false} to={116} />
        {/* the back of a flat hand, seen from the side: wrist, knuckles, fingers */}
        <Path d="M-46 128C-20 124 0 122 24 123C46 118 62 121 74 125L150 131C160 132 160 144 150 144L70 147C40 153 -10 151 -46 150" {...line} fill={colors.surfaceSecondary} />
      </Svg>
    </View>
  );
}

const DRAWINGS = [CloseDrawing, HandDrawing];

export function HowToCheck() {
  const { colors } = useTheme();
  const body = [styles.body, { color: colors.onSurfaceSecondary }];
  const source = (text: string) => <Text style={[styles.source, { color: colors.onSurfaceTertiary }]}>{text}</Text>;
  return (
    <View testID="how-to-check" style={[styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>How to check which side is open</Text>
      <Text style={[body, { marginTop: spacing.sm }]}>{CHECK_LEAD}</Text>

      {WAYS.map((w, i) => {
        const Drawing = DRAWINGS[i];
        return (
          <View key={w.head} style={styles.way}>
            <View style={styles.wayHead}>
              <View style={[styles.num, { backgroundColor: colors.surfaceInverse }]}>
                <Text style={[styles.numText, { color: colors.onSurfaceInverse }]}>{i + 1}</Text>
              </View>
              <Text accessibilityRole="header" style={[styles.head, { flex: 1, color: colors.onSurface }]}>{w.head}</Text>
            </View>
            <Text style={body}>{w.text}</Text>
            <Drawing />
            {source(w.source)}
          </View>
        );
      })}

      <View style={[styles.more, { borderTopColor: colors.divider }]}>
        {UNSURE.map((t) => (
          <View key={t.head}>
            <Text style={[styles.head, { color: colors.onSurface }]}>{t.head}</Text>
            <Text style={body}>{t.text}</Text>
            {t.from ? source(t.from) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.md },
  title: { fontFamily: fonts.semibold, fontSize: 18, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  way: { marginTop: spacing.xl, gap: spacing.sm },
  wayHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  numText: { fontFamily: fonts.semibold, fontSize: 14 },
  head: { fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 21, marginBottom: 2 },
  figure: { borderRadius: radius.md, padding: spacing.md, marginTop: spacing.xs },
  panels: { flexDirection: "row", gap: spacing.md },
  panel: { flex: 1, alignItems: "center" },
  panelHead: { fontFamily: fonts.semibold, fontSize: 14, marginTop: 4, textAlign: "center" },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, textAlign: "center" },
  source: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 2 },
  more: { borderTopWidth: 1, marginTop: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
});
