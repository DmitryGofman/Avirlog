import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Glow } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";
import { RESEARCH_ENABLED, SUPPORT_URL } from "@/src/lib/config";
import { fonts, spacing } from "@/src/theme/theme";

const SECTIONS: { heading: string; body: string }[] = [
  {
    heading: "The default: no account",
    body: "AvirLog works fully without an account. Everything you log — your breath states, optional mood/energy/focus scores, notes, tags, and settings — is stored only on your phone. Nothing is sent to us. Version 1.0 has no accounts at all.",
  },
  {
    heading: "If you make an account",
    body: "A later version may offer an account. If yours does, you can create an account with an email address and a password. Signing in is optional. When you are signed in, your logs, notes, tags, scores and settings are stored on AvirLog's server, so they are backed up and available on your other devices. Logs already on your phone are uploaded the first time you sign in, and the copy on your phone is kept. Your password is stored only as a bcrypt hash. We use your email address for sign-in, a verification code, and password reset codes. In Settings you can sign out, sign out of all devices, change your password, export your data, and delete your account. Deleting your account deletes your server data: logs, settings, sessions and consent records. We keep your server data until you delete it or your account. To stop password guessing, the server notes the internet address of sign-in attempts and drops it after a day. The companies that run the server and send our emails handle this data only for us.",
  },
  ...(RESEARCH_ENABLED
    ? [
      {
        heading: "Optional research contribution",
        body: "Off by default. It only applies if you have an account, and you can turn it off at any time in Settings. When it is on, these fields of your logs may be included in a research dataset: nostril side, blend, how open each side was, mood, energy and focus scores, local date, hour of day, timezone offset, and the time the entry was recorded. They are listed under a pseudonymous participant ID. Never included: your email, your name, your account ID, your free-text notes, or your tags. If you turn it off, your entries are left out of every later export. Copies that a researcher has already downloaded cannot be recalled. The in-app Everyone summary shows aggregate shares only once a minimum number of participants (5 by default) has joined. Your consent is recorded with a version and a time.",
      },
      ]
    : []),
  {
    heading: "What we do not do",
    body: "We do not use advertising. We do not use third-party analytics or tracking SDKs. We do not sell your data.",
  },
  {
    heading: "Mood logging",
    body: "Mood, energy and focus scores are optional. Mood logging is off by default and can be switched on in Settings.",
  },
  {
    heading: "Notifications",
    body: "If you enable reminders, AvirLog schedules local notifications on your device. They are generated on-device and are not routed through any server.",
  },
  {
    heading: "Apple Watch",
    body: "The AvirLog watch app lets you log Left / Both / Right from your wrist. It stores nothing itself and passes the log to your phone.",
  },
  {
    heading: "Your data and control",
    body: "You can export your data anytime from Settings → Export data. Without an account, deleting the app removes all of your data. With an account, delete your account in Settings to remove your server data; deleting the app alone does not delete it.",
  },
  {
    heading: "Children",
    body: "AvirLog is not directed to children under 13.",
  },
  {
    heading: "Health disclaimer",
    body: "AvirLog is a journal inspired by old books on Swara Yoga. It does not teach yoga. It is not medical advice and is not intended to diagnose, treat, or prevent any condition. If something about your health worries you, see a doctor.",
  },
  {
    heading: "Changes",
    body: "If this policy changes, we will update this page and the date above.",
  },
];

export default function PrivacyScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Glow />
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Pressable
          testID="privacy-back-button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/settings"))}
          hitSlop={12}
          style={styles.backBtn}
        >
          <Ionicons name="chevron-back" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={[styles.title, { color: colors.onSurface }]}>Privacy Policy</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[styles.updated, { color: colors.onSurfaceTertiary }]}>Last updated: December 2026</Text>
        <Text style={[styles.lead, { color: colors.onSurfaceSecondary }]}>
          AvirLog is a breath-awareness journal, private by default.
        </Text>

        {SECTIONS.map((s) => (
          <View key={s.heading} style={styles.block}>
            <Text style={[styles.heading, { color: colors.onSurface }]}>{s.heading}</Text>
            <Text style={[styles.body, { color: colors.onSurfaceSecondary }]}>{s.body}</Text>
          </View>
        ))}

        <Text style={[styles.contact, { color: colors.onSurfaceTertiary }]}>
          Questions?{" "}
          <Text accessibilityRole="link" style={styles.link} onPress={() => void Linking.openURL(SUPPORT_URL).catch(() => {})}>
            Help and contact
          </Text>
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  backBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.display, fontSize: 28, letterSpacing: -0.5 },
  link: { textDecorationLine: "underline" },
  scroll: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },
  updated: { fontFamily: fonts.medium, fontSize: 12, marginBottom: spacing.md },
  lead: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, marginBottom: spacing.lg },
  block: { marginBottom: spacing.lg },
  heading: { fontFamily: fonts.semibold, fontSize: 16, marginBottom: spacing.xs },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  contact: { fontFamily: fonts.regular, fontSize: 13, marginTop: spacing.sm },
});
