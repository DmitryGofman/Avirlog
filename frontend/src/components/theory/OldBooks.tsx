// The end of the Theory page: the path behind the practice, the mirror and its
// five shapes, and what each of the old books has to say.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { useTheme } from "@/src/context/ThemeContext";
import { COMMON, ELEMENTS, OLD_BOOKS, PATH } from "@/src/lib/oldBooks";
import { fonts, radius, spacing } from "@/src/theme/theme";

function Mist({ shape, color }: { shape: (typeof ELEMENTS)[number]["shape"]; color: string }) {
  return (
    <Svg width={44} height={44} viewBox="0 0 44 44">
      {shape === "square" && <Rect x={10} y={10} width={24} height={24} rx={2} fill={color} />}
      {shape === "half" && <Path d="M8 17h28a14 14 0 0 1-28 0z" fill={color} />}
      {shape === "triangle" && <Path d="M22 9l14 25H8z" fill={color} />}
      {shape === "circle" && <Circle cx={22} cy={22} r={13} fill={color} />}
      {shape === "dots" &&
        [[13, 15], [22, 11], [31, 16], [17, 24], [27, 25], [12, 32], [22, 34], [32, 32]].map(([x, y]) => (
          <Circle key={`${x}${y}`} cx={x} cy={y} r={2.4} fill={color} />
        ))}
    </Svg>
  );
}

function MirrorFigure() {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={"The five shapes of mist on the mirror. " + ELEMENTS.map((e) => `${e.name}, ${e.minutes} minutes`).join(". ")}
      style={[styles.mirror, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}
    >
      <View style={styles.shapes}>
        {ELEMENTS.map((e) => (
          <View key={e.name} style={styles.shape}>
            <Mist shape={e.shape} color={colors.stateBoth} />
            <Text style={[styles.shapeName, { color: colors.onSurface }]}>{e.name}</Text>
            <Text style={[styles.small, { color: colors.onSurfaceTertiary }]}>{e.minutes} min</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.small, { color: colors.onSurfaceTertiary, textAlign: "center" }]}>
        The mist on the mirror, and how long each is said to last within the hour. Tradition, not measured.
      </Text>
    </View>
  );
}

export function OldBooks() {
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const card = [styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }];
  const body = [styles.body, { color: colors.onSurfaceSecondary }];
  const points = (list: string[]) =>
    list.map((p) => (
      <View key={p} style={styles.point}>
        <View style={[styles.dot, { backgroundColor: colors.stateBoth }]} />
        <Text style={[body, { flex: 1 }]}>{p}</Text>
      </View>
    ));

  return (
    <>
      <View testID="theory-path" style={card}>
        <Text style={[styles.title, { color: colors.onSurface }]}>{PATH.title}</Text>
        {PATH.lines.map((l) => (
          <Text key={l} style={[body, styles.para]}>{l}</Text>
        ))}
        <MirrorFigure />
        {PATH.after.map((l) => (
          <Text key={l} style={[body, styles.para]}>{l}</Text>
        ))}
      </View>

      <View testID="theory-books" style={card}>
        <Text style={[styles.title, { color: colors.onSurface }]}>From the old books</Text>
        <Text style={[body, styles.para]}>What they share:</Text>
        {points(COMMON)}
        <Text style={[body, styles.para, { marginBottom: spacing.sm }]}>
          They also promise cures, luck and warnings of death. None of that has been shown, so it is left out here.
        </Text>
        {OLD_BOOKS.map((b) => {
          const on = open === b.key;
          return (
            <View key={b.key} style={[styles.book, { borderColor: colors.divider }]}>
              <Pressable
                testID={`book-${b.key}`}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                onPress={() => setOpen(on ? null : b.key)}
                style={({ pressed }) => [styles.bookHead, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.bookTitle, { color: colors.onSurface }]}>{b.title}</Text>
                  <Text style={[styles.small, { color: colors.onSurfaceTertiary }]}>{b.by}</Text>
                </View>
                <Ionicons name={on ? "chevron-up" : "chevron-down"} size={18} color={colors.onSurface} />
              </Pressable>
              {on ? (
                <View style={{ paddingBottom: spacing.md }}>
                  <Text style={body}>{b.what}</Text>
                  <Text style={[styles.label, { color: colors.onSurface }]}>Worth knowing</Text>
                  {points(b.key_points)}
                  <Text style={[styles.label, { color: colors.onSurface }]}>Nice to know</Text>
                  <Text style={body}>{b.nice}</Text>
                  {b.readers ? (
                    <>
                      <Text style={[styles.label, { color: colors.onSurface }]}>What readers say</Text>
                      <Text style={body}>{b.readers}</Text>
                    </>
                  ) : null}
                  <Pressable accessibilityRole="link" onPress={() => Linking.openURL(b.url).catch(() => {})} style={styles.link}>
                    <Text style={[styles.linkText, { color: colors.onSurface }]}>{b.link}</Text>
                    <Ionicons name="open-outline" size={14} color={colors.onSurface} />
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.md },
  title: { fontFamily: fonts.semibold, fontSize: 18, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  para: { marginTop: spacing.sm },
  point: { flexDirection: "row", gap: 10, marginTop: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  mirror: { borderRadius: radius.md, borderWidth: 1, padding: spacing.md, marginTop: spacing.md, gap: spacing.md },
  shapes: { flexDirection: "row" },
  shape: { flex: 1, alignItems: "center", gap: 2 },
  shapeName: { fontFamily: fonts.semibold, fontSize: 13 },
  book: { borderTopWidth: 1 },
  bookHead: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  bookTitle: { fontFamily: fonts.semibold, fontSize: 15.5 },
  label: { fontFamily: fonts.semibold, fontSize: 14, marginTop: spacing.md, marginBottom: 2 },
  link: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  linkText: { fontFamily: fonts.semibold, fontSize: 15, textDecorationLine: "underline" },
});
