import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { api } from "@/src/lib/api";
import { ACCOUNTS_ENABLED } from "@/src/lib/config";
import { isSummary, ResearchSummary, shareRows } from "@/src/lib/researchSummary";
import { fonts, radius, spacing, STATE_META } from "@/src/theme/theme";

// "Everyone" view promised by the research consent step. Shown only when
// signed in and opted in; any failure hides the card rather than showing an error.
export function ResearchCard() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [summary, setSummary] = useState<ResearchSummary | null>(null);

  const userId = user?.id;
  useEffect(() => {
    if (!ACCOUNTS_ENABLED || !userId) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const settings = await api<{ research_consent?: boolean }>("/settings");
        if (!settings?.research_consent) {
          if (!cancelled) setSummary(null);
          return;
        }
        const data = await api<unknown>("/research/summary");
        if (!cancelled && isSummary(data)) setSummary(data);
      } catch {
        if (!cancelled) setSummary(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!summary) return null;

  const rows = summary.available && summary.share ? shareRows(summary.share) : null;

  return (
    <View
      testID="insights-research-card"
      accessibilityLabel="Everyone, anonymized research summary"
      style={[styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Everyone</Text>
      {rows ? (
        <>
          {rows.map((r) => (
            <View key={r.key} style={styles.row}>
              <Text style={[styles.label, { color: colors.onSurfaceTertiary }]}>{STATE_META[r.key].label}</Text>
              <View style={[styles.track, { backgroundColor: colors.surfaceTertiary }]}>
                <View
                  style={[
                    styles.fill,
                    { width: `${Math.min(100, r.percent)}%`, backgroundColor: colors[STATE_META[r.key].colorKey] },
                  ]}
                />
              </View>
              <Text style={[styles.pct, { color: colors.onSurface }]}>{r.percent}%</Text>
            </View>
          ))}
          <Text testID="insights-research-count" style={[styles.note, { color: colors.onSurfaceTertiary }]}>
            From {summary.participants} {summary.participants === 1 ? "person" : "people"} who opted in.
          </Text>
        </>
      ) : (
        <Text testID="insights-research-empty" style={[styles.note, { color: colors.onSurfaceTertiary }]}>
          Not enough participants yet.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.md },
  title: { fontFamily: fonts.display, fontSize: 15, marginBottom: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.sm },
  label: { fontFamily: fonts.medium, fontSize: 13, width: 48 },
  track: { flex: 1, height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.pill },
  pct: { fontFamily: fonts.medium, fontSize: 13, width: 40, textAlign: "right" },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
});
