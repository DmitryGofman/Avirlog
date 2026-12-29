// The welcome pages, nine (ten with research on) in three runs:
//   1–5  what this is, why it exists, what the sides mean, how to check, every
//        way to log
//   6–8  set up: how often, what a reminder looks like, the widget
//   9–10 what you get to see, then the research question
//
// Page 6 and the last one write real settings. "Skip setup" jumps to 9 rather
// than the end, because the research question must never be skipped past.
//
// The claims are hedged to match src/lib/research.ts: the cycle is irregular and
// differs from person to person, and what a side means is tradition with mixed
// evidence. Do not tighten this into the tidier popular version.
import {useReducedMotion} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  Body,
  Dots,
  GhostButton,
  InfoCard,
  Page,
  Points,
  PrimaryButton,
  Small,
} from "@/src/components/onboarding/OnboardingChrome";
import { ControlCenterPreview, HomeScreenPreview, LockScreenPreview } from "@/src/components/onboarding/Previews";
import { ExampleDay } from "@/src/components/theory/Diagrams";
import { MoonMark, SunMark } from "@/src/components/SplitLog";
import { SkinArt } from "@/src/components/SkinArt";
import { useToast } from "@/src/components/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import { api } from "@/src/lib/api";
import { hapticPress } from "@/src/lib/haptics";
import { markOnboardingSeen } from "@/src/lib/onboarding";
import { ensurePermission, scheduleNextReminder } from "@/src/lib/notifications";
import { RESEARCH_ENABLED } from "@/src/lib/config";
import { SWARA } from "@/src/lib/swara";
import { fonts, radius, spacing } from "@/src/theme/theme";

const PAGES = RESEARCH_ENABLED ? 10 : 9;
// Zero-based. The three pages that get their own footer are named so the
// footer's branches can't drift out of step with the page order.
const REMINDER_PAGE = 5;
const BENEFITS_PAGE = 8;
const CONSENT_PAGE = 9;

// Mirrors INTERVALS in app/(tabs)/settings.tsx. An hour is preselected.
const INTERVALS = [
  { label: "30 sec", value: 30 },
  { label: "1 min", value: 60 },
  { label: "5 min", value: 300 },
  { label: "15 min", value: 900 },
  { label: "1 hour", value: 3600 },
];

export default function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { showToast } = useToast();
  const { width: windowWidth } = useWindowDimensions();
  const width = Platform.OS === "web" ? Math.min(windowWidth, 520) : windowWidth;

  const art = Math.min(width - 48, 340);
  const icon = (name: React.ComponentProps<typeof Ionicons>["name"]) => <Ionicons name={name} size={24} color={colors.onSurface} />;
  const number = (n: number) => (
    <View style={[styles.stepNum, { backgroundColor: colors.surfaceInverse }]}>
      <Text style={[styles.stepNumText, { color: colors.onSurfaceInverse }]}>{n}</Text>
    </View>
  );

  const reduced = useReducedMotion();
  const scroller = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);

  // Reminder page state, applied when they tap through.
  const [interval, setIntervalSeconds] = useState(3600);
  const [quiet, setQuiet] = useState(true);
  const [busy, setBusy] = useState(false);

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(PAGES - 1, i));
    scroller.current?.scrollTo({ x: next * width, animated: !reduced });
    setPage(next);
  };

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  // `consent` is only given on the research page.
  const finish = async (consent?: boolean) => {
    if (busy) return;
    setBusy(true);
    hapticPress();
    try {
      if (consent !== undefined) await api("/settings", { method: "PUT", body: { research_consent: consent } });
    } catch {
      // A failed write must not trap anyone in onboarding — the same switch
      // lives in Settings, and consent defaults to off.
      showToast("Could not save your choice. You can set it in Settings", "error");
    }
    await markOnboardingSeen();
    router.replace("/(tabs)/log");
  };

  // Turning reminders on needs permission first; declining is not a dead end.
  const enableReminders = async () => {
    if (busy) return;
    setBusy(true);
    hapticPress();
    try {
      if (Platform.OS !== "web") {
        const ok = await ensurePermission();
        if (!ok) {
          showToast("Allow notifications in system settings to get reminders", "error");
          setBusy(false);
          goTo(page + 1);
          return;
        }
      }
      const next = {
        reminder_enabled: true,
        reminder_interval_seconds: interval,
        quiet_hours_enabled: quiet,
      };
      await api("/settings", { method: "PUT", body: next });
      await scheduleNextReminder({
        ...next,
        quiet_start_minutes: 22 * 60,
        quiet_end_minutes: 7 * 60,
      });
    } catch {
      showToast("Could not set reminders. You can turn them on in Settings", "error");
    }
    setBusy(false);
    goTo(page + 1);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        style={styles.pager}
      >
        {/* 1 — what it is */}
        <Page title="Your breath changes sides. See when." width={width} centered>
          <View style={{ marginTop: 14, marginBottom: 26 }}><SkinArt height={Math.min(230, (width - 48) / 1.5)} /></View>
          <Body>
            One nostril is often more open than the other, and the side changes over hours. AvirLog
            makes noticing it quick and fun.
          </Body>
          <Small>No account needed. A journal, not medical advice.</Small>
        </Page>

        {/* 2 — why it exists */}
        <Page title="Why AvirLog exists" width={width} centered>
          <Points
            items={[
              { mark: icon("leaf-outline"), title: "To bring you back to your breath", text: "One small question, a few times a day: which side is open now?" },
              { mark: icon("person-outline"), title: "To find your own rhythm", text: "Everyone’s cycle is their own. A log shows yours instead of an average." },
              { mark: icon("flask-outline"), title: "To test an old idea", text: "Old books give each side its own best activities. See if that holds for you." },
              { mark: icon("people-outline"), title: "To map how people breathe", text: "If many people choose to share, real patterns can show." },
            ]}
          />
        </Page>

        {/* 3 — what the sides mean */}
        <Page title="The moon and the sun, in your breath" width={width} centered>
          <Points
            items={[
              { mark: <MoonMark color={colors.stateLeft} size={30} />, title: "Left · Ida, the moon", text: `Yin, the feminine. Linked with rest and recovery. A time for ${SWARA.left.brief.text}.` },
              { mark: <SunMark color={colors.stateRight} size={30} />, title: "Right · Pingala, the sun", text: `Yang, the masculine. Linked with energy and action. A time for ${SWARA.right.brief.text}.` },
              { mark: <View style={[styles.bothMark, { borderColor: colors.stateBoth }]} />, title: "Both · Sushumna", text: `The balance in between. A time for ${SWARA.both.brief.text}.` },
            ]}
          />
          <View style={{ marginTop: 22 }}>
            <Small>
              These meanings come from tradition. That the side changes is well measured; what a side
              does to you is not settled. Theory and evidence, in Settings, shows the studies for and
              against.
            </Small>
          </View>
        </Page>

        {/* 4 — how to check */}
        <Page title="Notice, then tap" width={width} centered>
          <View style={{ marginTop: 6, marginBottom: 24 }}><SkinArt height={Math.min(206, (width - 48) / 1.5)} words /></View>
          <Points
            items={[
              { mark: number(1), title: "Breathe in", text: "Which side feels freer? You may know right away." },
              { mark: number(2), title: "Not sure? Close one side", text: "Then the other. The side that breathes without effort is open." },
              { mark: number(3), title: "Or use your hand", text: "Breathe out onto the back of it. One stream is stronger." },
              { mark: number(4), title: "Tap", text: "That side, or Both if you cannot tell them apart." },
            ]}
          />
        </Page>

        {/* 5 — every way to log */}
        <Page title="Log the way that is easiest for you" width={width} centered>
          <ControlCenterPreview width={art} />
          <View style={{ height: 18 }} />
          <Points
            items={[
              { mark: icon("apps-outline"), title: "Widget", text: "On your Home Screen or Lock Screen. One tap, without opening the app." },
              { mark: icon("options-outline"), title: "Control Center", text: "The small buttons above. Swipe down from the top right, hold an empty spot, tap Add a Control and search for AvirLog. Needs iOS 18." },
              { mark: icon("notifications-outline"), title: "Reminder", text: "Answer from the card or the notification." },
              { mark: icon("watch-outline"), title: "Apple Watch", text: "Tap a side on your wrist." },
              { mark: icon("phone-portrait-outline"), title: "In the app", text: "Tap a side, or pull it to show how open it is." },
            ]}
          />
          <Small>Use one or all of them. Every log ends up in the same place.</Small>
        </Page>

        {/* 6 — reminders (writes settings) */}
        <Page eyebrow="Set up · 1 of 3" title="How often should we ask?" width={width}>
          <Body>
            A gentle reminder, on a steady rhythm. Skip one and the next still comes. Each log starts
            the count again.
          </Body>
          <View style={styles.pills}>
            {INTERVALS.map((i) => {
              const on = interval === i.value;
              return (
                <Pressable
                  key={i.value}
                  testID={`onboarding-interval-${i.value}`}
                  onPress={() => setIntervalSeconds(i.value)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: on ? colors.surfaceInverse : colors.surfaceTertiary,
                      borderColor: on ? colors.surfaceInverse : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: on ? colors.onSurfaceInverse : colors.onSurfaceTertiary },
                    ]}
                  >
                    {i.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Small>
            An hour is a good start. The short ones are for trying it out.
          </Small>
          <View
            style={[
              styles.quietRow,
              { backgroundColor: colors.surfaceTertiary, borderColor: colors.border },
            ]}
          >
            <View style={styles.quietText}>
              <Text style={[styles.quietTitle, { color: colors.onSurface }]}>Sleep time</Text>
              <Text style={[styles.quietSub, { color: colors.onSurfaceTertiary }]}>
                Silent from 22:00 to 07:00
              </Text>
            </View>
            <Switch
              testID="onboarding-quiet-switch"
              value={quiet}
              onValueChange={setQuiet}
              trackColor={{ false: colors.border, true: colors.brand }}
              thumbColor={quiet ? colors.surface : colors.onSurfaceTertiary}
            />
          </View>
        </Page>

        {/* 7 — what a reminder looks like */}
        <Page eyebrow="Set up · 2 of 3" title="Answer from the Lock Screen" width={width}>
          <LockScreenPreview width={art} />
          <View style={{ height: 18 }} />
          <Points
            items={[
              { mark: icon("albums-outline"), title: "The card", text: "Stays on the Lock Screen until you tap a side. iOS asks for Face ID first." },
              { mark: icon("notifications-outline"), title: "The notification", text: "Hold it to see Left, Both and Right. Works while the phone is locked." },
            ]}
          />
          <Small>Choose one or both in Settings, under Reminders.</Small>
        </Page>

        {/* 8 — the widget */}
        <Page eyebrow="Set up · 3 of 3" title="Add the widget" width={width}>
          <HomeScreenPreview width={art} />
          <View style={{ height: 18 }} />
          <Points
            items={[
              { mark: number(1), title: "Hold your Home Screen", text: "Tap Edit, then Add Widget." },
              { mark: number(2), title: "Search for AvirLog", text: "Breath Log has the three buttons. Breath Blend has set percentages." },
              { mark: number(3), title: "Add it", text: "Now one tap on a side logs it, without opening the app." },
            ]}
          />
          <Small>There is one for the Lock Screen and for Apple Watch too.</Small>
        </Page>

        {/* 9 — what you get to see */}
        <Page title="What you will see" width={width} centered>
          <ExampleDay />
          <View style={{ height: 22 }} />
          <Points
            items={[
              { mark: icon("time-outline"), title: "How long between switches", text: "Your own number, not a rule from a book." },
              { mark: icon("calendar-outline"), title: "Which side led each day", text: "A calendar of your breath, beside the moon and the sun." },
              { mark: icon("happy-outline"), title: "How you felt", text: "Add mood, energy and focus, and compare them with the side." },
            ]}
          />
        </Page>

        {/* 10 — research consent */}
        {RESEARCH_ENABLED && (
          <Page eyebrow="One question before you start" title="Together, we can map how people breathe" width={width}>
            <Body>
              AvirLog is also a research project. If you make an account and say yes, some fields of your
              logs may join a research dataset, under a code instead of your name.
            </Body>
            <InfoCard
              title="Shared"
              text="Nostril side, blend, how open each side was, mood / energy / focus scores, date, hour, timezone offset and time recorded."
            />
            <InfoCard title="Never shared" text="Your email, name, account ID, notes or tags." />
            <InfoCard
              title="Your call, always"
              text="Off unless you say yes, and only used with an account. Turn it off any time in Settings: later exports leave you out, but copies already downloaded cannot be recalled."
            />
            <Small>The Everyone summary appears once enough people have joined.</Small>
          </Page>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <Dots count={PAGES} index={page} />
        {page === CONSENT_PAGE ? (
          <>
            <PrimaryButton
              testID="onboarding-consent-yes"
              label="Count me in"
              onPress={() => finish(true)}
              disabled={busy}
            />
            <GhostButton
              testID="onboarding-consent-no"
              label="Not now, just log privately"
              onPress={() => finish(false)}
            />
          </>
        ) : page === REMINDER_PAGE ? (
          <>
            <PrimaryButton
              testID="onboarding-enable-reminders"
              label="Turn on reminders"
              onPress={enableReminders}
              disabled={busy}
            />
            <GhostButton
              testID="onboarding-skip-setup"
              label="Skip, I’ll do it in Settings"
              onPress={() => goTo(BENEFITS_PAGE)}
            />
          </>
        ) : (
          <PrimaryButton
            testID="onboarding-continue"
            label={page === PAGES - 1 ? "Start" : "Continue"}
            onPress={() => (page === PAGES - 1 ? finish() : goTo(page + 1))}
            disabled={busy}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pager: { flex: 1 },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },

  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  pill: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  pillText: { fontFamily: fonts.medium, fontSize: 14 },

  quietRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  quietText: { flex: 1 },
  quietTitle: { fontFamily: fonts.semibold, fontSize: 16 },
  quietSub: { fontFamily: fonts.regular, fontSize: 14, marginTop: 1 },

  bothMark: { width: 24, height: 24, borderRadius: 12, borderWidth: 5, marginTop: 2 },
  stepNum: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontFamily: fonts.semibold, fontSize: 14 },
});
