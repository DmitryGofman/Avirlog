// Shared furniture for the welcome flow: the page shell, the progress dots,
// and the two button styles. Kept in one module-scope file so the pages stay
// declarative and nothing rebuilds a component type mid-flow.
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { journalTitle , fonts, radius, spacing } from "@/src/theme/theme";
import { useTheme } from "@/src/context/ThemeContext";

/** One page: an eyebrow, a headline, and whatever body the page supplies. */
export function Page({
  eyebrow,
  title,
  children,
  width,
  centered,
}: {
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
  width: number;
  centered?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.page, { width }]}>
      <ScrollView
        contentContainerStyle={[styles.pageScroll, centered && styles.pageCentered]}
        showsVerticalScrollIndicator={false}
      >
        {eyebrow ? <Text style={[styles.eyebrow, { color: colors.onSurfaceTertiary }]}>{eyebrow}</Text> : null}
        <Text style={[styles.title, { ...journalTitle, fontSize: 32, lineHeight: 38 }, { color: colors.onSurface }]}>{title}</Text>
        {children}
      </ScrollView>
    </View>
  );
}

/** A short list of points: a mark, what it is, and one line about it. */
export function Points({ items }: { items: { mark: React.ReactNode; title: string; text: string }[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.points}>
      {items.map((p) => (
        <View key={p.title} style={styles.point}>
          <View style={styles.mark}>{p.mark}</View>
          <View style={styles.cardText}>
            <Text style={[styles.pointTitle, { color: colors.onSurface }]}>{p.title}</Text>
            <Text style={[styles.pointText, { color: colors.onSurfaceSecondary }]}>{p.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Body({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.body, { color: colors.onSurfaceSecondary }]}>{children}</Text>;
}

export function Small({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.small, { color: colors.onSurfaceTertiary }]}>{children}</Text>;
}

/** A titled card, used for the three states and the benefit list. */
export function InfoCard({
  pip,
  title,
  text,
}: {
  pip?: string;
  title: string;
  text: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}
    >
      {pip ? <View style={[styles.pip, { backgroundColor: pip }]} /> : null}
      <View style={styles.cardText}>
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{title}</Text>
        <Text style={[styles.cardBody, { color: colors.onSurfaceSecondary }]}>{text}</Text>
      </View>
    </View>
  );
}

export function Dots({ count, index }: { count: number; index: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            i === index && styles.dotOn,
            { backgroundColor: i === index ? colors.onSurface : colors.border },
          ]}
        />
      ))}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  testID,
  disabled,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primary,
        { backgroundColor: colors.brandPrimary, opacity: disabled ? 0.5 : pressed ? 0.9 : 1 },
      ]}
    >
      <Text style={[styles.primaryText, { color: colors.onBrandPrimary }]}>{label}</Text>
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.ghost, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Text style={[styles.ghostText, { color: colors.onSurfaceTertiary }]}>{label}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1 },
  pageScroll: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  pageCentered: { flexGrow: 1, justifyContent: "center" },
  eyebrow: { fontFamily: fonts.medium, fontSize: 14 },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.5,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, marginBottom: spacing.md },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: spacing.sm },
  card: {
    flexDirection: "row",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  pip: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  cardText: { flex: 1 },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 15, marginBottom: 2 },
  cardBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  points: { gap: 20, marginTop: spacing.sm },
  point: { flexDirection: "row", gap: 14 },
  mark: { width: 30, alignItems: "center", paddingTop: 1 },
  pointTitle: { fontFamily: fonts.semibold, fontSize: 17, marginBottom: 2 },
  pointText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  dots: { flexDirection: "row", gap: 5, justifyContent: "center", marginBottom: spacing.md },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dotOn: { width: 16 },
  primary: {
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { fontFamily: fonts.semibold, fontSize: 16 },
  ghost: { height: 40, alignItems: "center", justifyContent: "center", marginTop: spacing.xs },
  ghostText: { fontFamily: fonts.medium, fontSize: 14 },
});
