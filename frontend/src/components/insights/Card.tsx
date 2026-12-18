import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { fonts, NostrilState, radius, spacing, STATE_META } from "@/src/theme/theme";

// Shared section card for the Insights charts: title, chart, plain caption.
export function InsightCard({
  title,
  caption,
  children,
  testID,
}: {
  title: string;
  caption?: string;
  children: React.ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
      {children}
      {caption ? (
        <Text style={[styles.caption, { color: colors.onSurfaceTertiary }]}>{caption}</Text>
      ) : null}
    </View>
  );
}

export function EmptyNote({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={[styles.empty, { color: colors.onSurfaceTertiary }]}>{text}</Text>;
}

export function StateLegend({ states = ["left", "both", "right"] as NostrilState[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.legendRow}>
      {states.map((s) => (
        <View key={s} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors[STATE_META[s].colorKey] }]} />
          <Text style={[styles.legendText, { color: colors.onSurfaceTertiary }]}>
            {STATE_META[s].label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  title: { fontFamily: fonts.display, fontSize: 15, marginBottom: spacing.md },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, marginTop: spacing.md },
  empty: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  legendRow: { flexDirection: "row", gap: spacing.lg, marginTop: spacing.sm, justifyContent: "center" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: fonts.medium, fontSize: 12 },
});
