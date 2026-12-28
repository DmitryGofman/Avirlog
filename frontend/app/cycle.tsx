// Find your true cycle: how to catch a switch, what fools you, and how your own log compares with the old timetable.
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Glow } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";
import { api, daysAgoStr, todayStr } from "@/src/lib/api";
import { formatDuration, settle, switchStats } from "@/src/lib/insightsStats";
import { approximatePlace } from "@/src/lib/place";
import { moonPhaseFraction } from "@/src/lib/sky";
import { sunTimes } from "@/src/lib/sun";
import { timetableMatch } from "@/src/lib/swaraCalendar";
import { CATCH, FOOLS, Tip } from "@/src/lib/trueCycle";
import { BreathLog, fonts, journalTitle, radius, spacing } from "@/src/theme/theme";

const ENOUGH = 20;

export default function CycleScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [logs, setLogs] = useState<BreathLog[] | null>(null);
  useEffect(() => {
    api<BreathLog[]>(`/logs?start=${daysAgoStr(29)}&end=${todayStr()}`)
      .then((d) => setLogs(settle(d).logs))
      .catch(() => {});
  }, []);

  const s = logs ? switchStats(logs) : null;
  const place = approximatePlace();
  const match =
    logs && place ? timetableMatch(logs, (d) => sunTimes(d, place.lat, place.lon).sunrise, (d) => moonPhaseFraction(d)) : null;

  const card = [styles.card, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }];
  const body = [styles.body, { color: colors.onSurfaceSecondary }];
  const tips = (title: string, list: Tip[]) => (
    <View style={card}>
      <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{title}</Text>
      {list.map((t) => (
        <View key={t.head} style={styles.tip}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.tipHead, { color: colors.onSurface }]}>{t.head}</Text>
            <Text style={body}>{t.text}</Text>
            {t.source ? (
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(t.source!.url).catch(() => {})}>
                <Text style={[styles.source, { color: colors.onSurfaceTertiary }]}>{t.source.label}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Glow />
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable
          testID="cycle-back-button"
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/insights"))}
          hitSlop={12}
          style={styles.backBtn}
        >
          <Ionicons name="chevron-back" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[journalTitle, styles.title, { color: colors.onSurface }]}>Find your true cycle</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xxl }]} showsVerticalScrollIndicator={false}>
        <Text style={[body, { marginBottom: spacing.lg }]}>
          Books give an hour for each side. Studies measure around two hours or more, and it differs from person to person. Yours is in your own log, if you keep noticing.
        </Text>

        {s?.uncertaintyMs ? (
          <View testID="cycle-yours" style={card}>
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Your log so far</Text>
            <Text style={[body, styles.para]}>
              {s.medianMs
                ? `In the last 30 days, a side usually lasted about ${formatDuration(s.medianMs)}.`
                : "There are not enough switches yet to say how long a side lasts."}{" "}
              You check about every {formatDuration(s.uncertaintyMs)}. Changes that come faster than{" "}
              {formatDuration(s.uncertaintyMs * 2)} can slip past you, so the true figure may be shorter.
            </Text>
          </View>
        ) : null}

        <Pressable
          testID="cycle-check-link"
          accessibilityRole="button"
          onPress={() => router.push("/learn")}
          style={({ pressed }) => [card, styles.link, { opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Which side is open?</Text>
            <Text style={body}>Two ways to check, step by step.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
        </Pressable>
        {tips("Catch the switch", CATCH)}
        {tips("What can fool you", FOOLS)}

        <View testID="cycle-timetable" style={card}>
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>You and the old timetable</Text>
          <Text style={[body, styles.para]}>
            The old books say which side is open in every hour, counted from sunrise and the day of the moon. Your log can test that.
          </Text>
          {match && match.total >= ENOUGH ? (
            <>
              <Text style={[styles.big, { color: colors.onSurface }]}>{Math.round((match.hits / match.total) * 100)}%</Text>
              <Text style={body}>
                of your Left and Right readings agreed: {match.hits} of {match.total} in 30 days. Guessing would get about half. A number near 50 means the timetable does not describe you.
              </Text>
            </>
          ) : (
            <Text style={[body, styles.para, { color: colors.onSurface }]}>
              {match || !logs ? `This needs at least ${ENOUGH} Left or Right readings in 30 days.` : "This needs the sunrise time, which is not known for your time zone."}
            </Text>
          )}
        </View>

        <Pressable
          testID="cycle-theory-link"
          accessibilityRole="button"
          onPress={() => router.push("/theory")}
          style={({ pressed }) => [card, styles.link, { opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.onSurface }]}>Theory &amp; evidence</Text>
            <Text style={body}>The studies, the old books, and the deeper path.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  backBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 28, lineHeight: 33, flexShrink: 1 },
  scroll: { paddingHorizontal: spacing.xl },
  card: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, marginBottom: spacing.md },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 18, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  para: { marginTop: spacing.sm },
  tip: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  tipHead: { fontFamily: fonts.semibold, fontSize: 15.5, marginBottom: 2 },
  source: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 4, textDecorationLine: "underline" },
  big: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 52, letterSpacing: -1.2, marginTop: spacing.sm },
  link: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
