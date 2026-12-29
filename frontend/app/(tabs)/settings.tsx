import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInRight, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FlagArt } from "@/src/components/FlagArt";
import { useTabBarSpace } from "@/src/components/TabBar";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { Card, Line, Note, Option, PrefSwitch, Segments, SwitchLine } from "@/src/components/settings/Parts";
import { DayStrip, PictureChoice, SkinPicture, ThemeSwatch } from "@/src/components/settings/Pictures";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { Glow } from "@/src/components/Glass";
import { useTheme } from "@/src/context/ThemeContext";
import { api } from "@/src/lib/api";
import { ACCOUNTS_ENABLED, RESEARCH_ENABLED, SUPPORT_URL } from "@/src/lib/config";
import {
  cancelReminders,
  disableReminders,
  ensurePermission,
  ReminderCheck,
  reminderCheck,
  ReminderStyle,
  scheduleNextReminder,
  sendTestReminder,
} from "@/src/lib/notifications";
import { buildStamp, CODE_REVISION_NOTE } from "@/src/lib/buildInfo";
import { hapticLogged, setHapticsEnabled } from "@/src/lib/haptics";
import { resetOnboarding } from "@/src/lib/onboarding";
import { DevicePrefs, setDevicePrefs, useDevicePrefs } from "@/src/lib/devicePrefs";
import { CustomThemeEditor } from "@/src/components/CustomThemeEditor";
import { useCustomTheme } from "@/src/lib/customThemeStore";
import { CLOTHS, lookFor, themeLabel } from "@/src/lib/skins";
import { remindersPerDay } from "@/src/lib/reminderDay";
import { resyncWatch } from "@/src/lib/watchBridge";
import { papers, paperNames, fonts, radius, spacing } from "@/src/theme/theme";
import { setWidgetAdvanced, setWidgetTapFeedback } from "@/src/lib/widgetBridge";

interface Settings {
  reminder_enabled: boolean;
  reminder_interval_seconds: number;
  quiet_hours_enabled: boolean;
  quiet_start_minutes: number;
  quiet_end_minutes: number;
  theme: "light" | "dark";
  mood_journaling: boolean;
  advanced_logging: boolean;
  advanced_style: "blend" | "pad";
  reminder_style: ReminderStyle;
  widget_tap_feedback: boolean;
  reminder_sound: boolean;
  haptics_enabled: boolean;
  research_consent: boolean;
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// The reminder check, as plain lines a person can read out or screenshot.
function checkLines(c: ReminderCheck): string[] {
  const yesNo = (v: boolean | null) => (v === null ? "unknown" : v ? "on" : "off");
  const card: Record<ReminderCheck["card"], string> = {
    unsupported: "not available in this build",
    off: "turned off for AvirLog in iOS Settings",
    none: "none booked",
    waiting: c.cardAt ? `booked, appears at ${clock(c.cardAt)}` : "booked, waiting to appear",
    counting: "showing, counting down",
    due: "showing, due now",
  };
  return [
    `Notifications: ${c.permission} · banners ${yesNo(c.banners)} · sounds ${yesNo(c.sounds)}`,
    c.booked
      ? `Booked: ${c.booked} · next ${clock(c.nextAt)} · last ${clock(c.lastAt)}`
      : "Booked: none",
    `Live Activity card: ${card[c.card]}`,
    ...(c.cardError ? [`iOS refused the last card: ${c.cardError}`] : []),
    `Checked at ${clock(Date.now())}`,
  ];
}

const TEST_NOTES: Record<ReminderStyle, string> = {
  banner: "A notification, in 5 seconds.",
  live: "The card, on your Lock Screen now.",
  both: "The card now, and a notification in 5 seconds.",
};

const LIVE_LEADS: Option<DevicePrefs["live_lead_minutes"]>[] = [
  { label: "When due", value: 0 },
  { label: "2 min", value: 2 },
  { label: "5 min", value: 5 },
  { label: "10 min", value: 10 },
];

const INTERVALS: Option<number>[] = [
  { label: "1 min", value: 60 },
  { label: "5 min", value: 300 },
  { label: "15 min", value: 900 },
  { label: "1 hour", value: 3600 },
];
/** Stands for "any other interval", typed in. */
const OTHER = -1;

const STYLES: Option<ReminderStyle>[] = [
  { label: "Notification", value: "banner" },
  { label: "Card", value: "live" },
  { label: "Both", value: "both" },
];

const STYLE_NOTES: Record<ReminderStyle, string> = {
  banner: "It buzzes. Hold it to log, even while the phone is locked. No card on the Lock Screen.",
  live: "A card with the log buttons, on the Lock Screen and in the Dynamic Island. iOS asks for Face ID before its buttons work, and keeps cards silent: choose Both to feel each reminder and to log while locked.",
  both: "The card shows the log buttons, and the notification buzzes when it is due.",
};

function fmtInterval(sec: number): string {
  if (sec < 60 || (sec < 600 && sec % 60)) return `${sec} sec`;
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  const hours = Math.round(sec / 360) / 10;
  return hours === 1 ? "hour" : `${hours} hours`;
}

function fmtClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

type Page = "look" | "reminders" | "logging" | "widgets" | "insights" | "you";
const PAGE_TITLES: Record<Page, string> = {
  look: "Look",
  reminders: "Reminders",
  logging: "Logging",
  widgets: "Widgets and watch",
  insights: "Insights",
  you: "You and your data",
};

export default function SettingsScreen() {
  const { colors, themeName, setPaper, skin, setSkin, cloth } = useTheme();
  const customTheme = useCustomTheme();
  const devicePrefs = useDevicePrefs();
  const [editColors, setEditColors] = useState(false);
  const {
    user,
    signOut,
    signOutEverywhere,
    deleteAccount,
    changePassword,
    verifyEmail,
    resendVerification,
  } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const barSpace = useTabBarSpace();
  const router = useRouter();

  const [settings, setSettings] = useState<Settings | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customValue, setCustomValue] = useState("");
  const [quietEdit, setQuietEdit] = useState<null | "start" | "end">(null);
  const [quietValue, setQuietValue] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [nextPw, setNextPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api<Settings>("/settings")
      .then((s) => {
        // The haptics module keeps its own cached copy so it can fire
        // synchronously; reconcile it with the stored settings on open.
        setHapticsEnabled(s.haptics_enabled ?? true);
        setSettings({
          ...s,
          mood_journaling: s.mood_journaling ?? false,
          advanced_logging: s.advanced_logging ?? false,
          advanced_style: s.advanced_style ?? "blend",
          reminder_style: s.reminder_style ?? "both",
          widget_tap_feedback: s.widget_tap_feedback ?? true,
          reminder_sound: s.reminder_sound ?? true,
          haptics_enabled: s.haptics_enabled ?? true,
          research_consent: s.research_consent ?? false,
        });
      })
      .catch(() => showToast("Could not load settings", "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-arm the chained reminder whenever a relevant setting changes.
  const rearm = (s: Settings) => {
    if (s.reminder_enabled && Platform.OS !== "web") {
      scheduleNextReminder(s).catch(() => {});
    }
  };

  const persist = async (next: Settings) => {
    setSettings(next);
    try {
      await api("/settings", { method: "PUT", body: next });
    } catch {
      showToast("Could not save settings", "error");
    }
  };

  const toggleReminders = async (enabled: boolean) => {
    if (!settings) return;
    if (enabled && Platform.OS !== "web") {
      const ok = await ensurePermission();
      if (!ok) {
        showToast("Allow notifications in system settings to get reminders", "error");
        return;
      }
    }
    const next = { ...settings, reminder_enabled: enabled };
    if (enabled) {
      await scheduleNextReminder(next);
      showToast(`Reminders every ${fmtInterval(next.reminder_interval_seconds)}`);
    } else {
      await disableReminders();
    }
    persist(next);
  };

  const toggleMoodJournaling = (enabled: boolean) => {
    if (!settings) return;
    persist({ ...settings, mood_journaling: enabled });
  };

  // Pull on the Log screen keeps the sides adding to 100; Advanced parts them.
  // Turning it on also moves the Log screen to Pull, where it shows.
  const setAdvancedLogging = (on: boolean) => {
    if (!settings) return;
    persist({
      ...settings,
      advanced_style: on ? "pad" : "blend",
      ...(on ? { advanced_logging: true } : {}),
    });
    // The widgets and the Live Activity offer ready-made blends with Pull.
    if (on) setWidgetAdvanced(true);
  };

  const toggleWidgetTapFeedback = (enabled: boolean) => {
    if (!settings) return;
    persist({ ...settings, widget_tap_feedback: enabled });
    setWidgetTapFeedback(enabled);
  };

  const toggleResearchConsent = (enabled: boolean) => {
    if (!settings) return;
    // The store stamps research_consent_at / research_revoked_at itself.
    persist({ ...settings, research_consent: enabled });
    showToast(
      enabled ? "Thank you — your anonymized logs may join the research" : "Opted out of research",
    );
  };

  const toggleHaptics = (enabled: boolean) => {
    if (!settings) return;
    persist({ ...settings, haptics_enabled: enabled });
    setHapticsEnabled(enabled);
    // Fire one immediately so turning it on demonstrates what it feels like.
    if (enabled) hapticLogged();
  };

  const toggleReminderSound = async (enabled: boolean) => {
    if (!settings) return;
    const next = { ...settings, reminder_sound: enabled };
    persist(next);
    // The armed reminder already carries its sound flag — re-arm so the change
    // applies to the next one rather than the one after it.
    if (next.reminder_enabled && Platform.OS !== "web") {
      await scheduleNextReminder(next).catch(() => {});
    }
  };

  // Changing the alert style re-arms the chain so the switch takes effect on
  // the very next reminder rather than the one after it.
  const setReminderStyleValue = async (style: ReminderStyle) => {
    if (!settings) return;
    const next = { ...settings, reminder_style: style };
    persist(next);
    if (next.reminder_enabled && Platform.OS !== "web") {
      await cancelReminders();
      await scheduleNextReminder(next).catch(() => {});
    }
  };

  // Reminder check: what iOS says is booked on this phone, read on demand.
  const [check, setCheck] = useState<ReminderCheck | null>(null);
  const runCheck = async () => {
    if (!settings) return;
    try {
      setCheck(await reminderCheck(settings));
    } catch {
      showToast("Could not read the reminders", "error");
    }
  };
  const testReminder = async () => {
    if (!settings) return;
    try {
      const problem = await sendTestReminder(settings);
      if (problem) return showToast(`The card could not be shown. ${problem}`, "error");
      const style = settings.reminder_style;
      showToast(
        style === "live"
          ? "The card is up. Lock your phone to see it."
          : style === "both"
            ? "The card is up, and a notification follows in 5 seconds. Lock your phone to see both."
            : "Test notification in 5 seconds. Lock your phone to see it as you normally would.",
      );
    } catch {
      showToast("Could not send the test", "error");
    }
  };

  // How long before a reminder the Live Activity card appears.
  const setLiveLead = async (minutes: DevicePrefs["live_lead_minutes"]) => {
    await setDevicePrefs({ live_lead_minutes: minutes });
    if (settings?.reminder_enabled && Platform.OS !== "web") {
      await scheduleNextReminder(settings).catch(() => {});
    }
  };

  const setInterval = (seconds: number) => {
    if (!settings) return;
    const next = { ...settings, reminder_interval_seconds: seconds };
    rearm(next);
    persist(next);
  };

  const saveCustom = () => {
    const v = parseInt(customValue, 10);
    if (isNaN(v) || v < 5 || v > 86400) {
      showToast("Enter seconds between 5 and 86400", "error");
      return;
    }
    setInterval(v);
    setCustomOpen(false);
    showToast("Reminder interval saved");
  };

  const toggleQuiet = (enabled: boolean) => {
    if (!settings) return;
    const next = { ...settings, quiet_hours_enabled: enabled };
    rearm(next);
    persist(next);
  };

  const saveQuiet = () => {
    if (!settings || !quietEdit) return;
    const h = parseInt(quietValue, 10);
    if (isNaN(h) || h < 0 || h > 23) {
      showToast("Enter an hour between 0 and 23", "error");
      return;
    }
    const next =
      quietEdit === "start"
        ? { ...settings, quiet_start_minutes: h * 60 }
        : { ...settings, quiet_end_minutes: h * 60 };
    rearm(next);
    persist(next);
    setQuietEdit(null);
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const data = await api("/export");
      const json = JSON.stringify(data, null, 2);
      if (Platform.OS === "web") {
        await navigator.clipboard.writeText(json);
        showToast("Export copied to clipboard");
      } else {
        await Share.share({ message: json, title: "AvirLog export" });
      }
    } catch {
      showToast("Export failed", "error");
    } finally {
      setExporting(false);
    }
  };

  const savePassword = async () => {
    setPwError(null);
    if (!currentPw) {
      setPwError("Enter your current password.");
      return;
    }
    if (nextPw.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      await changePassword(currentPw, nextPw);
      setPwOpen(false);
      setCurrentPw("");
      setNextPw("");
      showToast("Password changed. Other devices were signed out.");
    } catch (e: any) {
      setPwError(e.message ?? "Could not change password");
    } finally {
      setBusy(false);
    }
  };

  const submitVerifyCode = async () => {
    setVerifyError(null);
    if (verifyCode.trim().length !== 6) {
      setVerifyError("Enter the 6-digit code from your email.");
      return;
    }
    setBusy(true);
    try {
      await verifyEmail(verifyCode);
      setVerifyOpen(false);
      setVerifyCode("");
      showToast("Email verified");
    } catch (e: any) {
      setVerifyError(e.message ?? "Could not verify email");
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setVerifyError(null);
    try {
      await resendVerification();
      showToast("A new code is on its way");
    } catch (e: any) {
      setVerifyError(e.message ?? "Could not send a code");
    }
  };

  const signOutAll = async () => {
    try {
      await signOutEverywhere();
    } catch (e: any) {
      showToast(e.message ?? "Could not sign out everywhere", "error");
    }
  };

  const confirmDeleteAccount = async () => {
    setBusy(true);
    try {
      await deleteAccount();
      // The on-device copy is gone: stop any armed reminder and show defaults.
      await disableReminders().catch(() => {});
      api<Settings>("/settings").then(setSettings).catch(() => {});
      setDeleteOpen(false);
      setBusy(false);
    } catch {
      showToast("Could not delete account", "error");
      setBusy(false);
    }
  };

  const isPresetInterval = INTERVALS.some((i) => i.value === settings?.reminder_interval_seconds);

  // One page at a time inside the tab, so the bar stays where it is.
  const [page, setPage] = useState<Page | null>(null);
  const scroll = useRef<ScrollView>(null);
  const listAt = useRef(0);
  const open = (next: Page | null) => {
    setPage(next);
    // Back on the list, return to where it was left.
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: next ? 0 : listAt.current, animated: false }));
  };
  const openRef = useRef(open);
  openRef.current = open;
  const navigation = useNavigation();
  useEffect(
    // Tapping the Settings tab again goes back to the list, as iOS apps do.
    () => navigation.addListener("tabPress" as never, () => { if (navigation.isFocused()) openRef.current(null); }),
    [navigation],
  );
  useEffect(() => {
    if (!page) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      openRef.current(null);
      return true;
    });
    return () => back.remove();
  }, [page]);
  // Swiping in from the left edge goes back too.
  const edgeSwipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => g.x0 < 32 && g.dx > 14 && Math.abs(g.dy) < g.dx,
        onPanResponderRelease: (_, g) => {
          if (g.dx > 60) openRef.current(null);
        },
      }),
    [],
  );

  const { width: screen } = useWindowDimensions();
  const cardWidth = Math.min(screen, 700) - 32;
  const pickWidth = (cardWidth - 32 - 12) / 2 - 10;

  const every = settings ? fmtInterval(settings.reminder_interval_seconds) : "";
  const plan = settings && {
    quiet: settings.quiet_hours_enabled,
    start: settings.quiet_start_minutes,
    end: settings.quiet_end_minutes,
    intervalSeconds: settings.reminder_interval_seconds,
  };
  const clothName = CLOTHS.find((c) => c.id === cloth)?.name.toLowerCase();
  const themeNow = themeLabel(themeName).toLowerCase();
  const advanced = settings?.advanced_style === "pad";
  const lead = devicePrefs.live_lead_minutes;
  const threeOf = (name: typeof themeName) => {
    const own = lookFor(name, cloth, customTheme);
    return skin === "split"
      ? [own.split.left, own.split.right]
      : [own.flags.left.top, own.flags.both.top, own.flags.right.top];
  };

  const list = (
    <>
      <Pressable
        testID="settings-page-look"
        accessibilityRole="button"
        accessibilityLabel="Look"
        onPress={() => open("look")}
        style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
      >
        <Card>
          <SkinPicture skin={skin} width={cardWidth} height={190} />
          <View pointerEvents="none">
            <Line
              label="Look"
              value={skin === "split" ? `Split, ${themeNow}` : `Flags, ${clothName}, ${themeNow}`}
              testID="settings-look-row"
              right={<Ionicons name="chevron-forward" size={17} color={colors.onSurfaceTertiary} />}
            />
          </View>
        </Card>
      </Pressable>
      <Card>
        <Line
          icon="notifications-outline"
          label="Reminders"
          value={!settings ? "" : settings.reminder_enabled ? `Every ${every}` : "Off"}
          testID="settings-page-reminders"
          onPress={() => open("reminders")}
        />
        <Line
          icon="options-outline"
          label="Logging"
          value={!settings ? "" : advanced ? "Advanced" : "Simple"}
          testID="settings-page-logging"
          onPress={() => open("logging")}
        />
        <Line
          icon="grid-outline"
          label={Platform.OS === "ios" ? "Widgets and watch" : "Widgets"}
          value={Platform.OS === "ios" ? (devicePrefs.watch_reminders ? "Watch on" : "Watch off") : undefined}
          testID="settings-page-widgets"
          onPress={() => open("widgets")}
        />
      </Card>
      <Card>
        <Line
          icon="stats-chart-outline"
          label="Insights"
          value={devicePrefs.insights_show_scores || devicePrefs.lunar_panel ? "More charts" : "Basic"}
          testID="settings-page-insights"
          onPress={() => open("insights")}
        />
        <Line
          icon="person-outline"
          label="You and your data"
          value={ACCOUNTS_ENABLED ? (user ? "Signed in" : "Not signed in") : "On this phone"}
          testID="settings-page-you"
          onPress={() => open("you")}
        />
      </Card>
    </>
  );

  const lookPage = (
    <>
      <Card>
        <View style={styles.block}>
          <View style={styles.choices}>
            {(
              [
                ["split", "Split"],
                ["banners", "Flags"],
              ] as const
            ).map(([value, name]) => (
              <PictureChoice key={value} testID={`skin-${value}`} label={name} on={skin === value} onPress={() => setSkin(value)}>
                <SkinPicture skin={value} width={pickWidth} height={112} radius={14} />
              </PictureChoice>
            ))}
          </View>
          <Note>The widgets, the Lock Screen card and the watch wear the same skin.</Note>
        </View>
        {skin === "banners" ? (
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.onSurface }]}>Cloth</Text>
            <View style={styles.choices}>
              {CLOTHS.map((c) => (
                <PictureChoice
                  key={c.id}
                  testID={`cloth-${c.id}`}
                  label={c.name}
                  on={cloth === c.id}
                  onPress={() => void setDevicePrefs({ flag_cloth: c.id })}
                >
                  <View style={{ width: 40, height: 108, marginHorizontal: 14 }}>
                    <FlagArt side="left" cloth={c.id} hue={lookFor(themeName, c.id, customTheme).flags.left} words={false} />
                  </View>
                </PictureChoice>
              ))}
            </View>
            <Note>{CLOTHS.find((c) => c.id === cloth)?.about}.</Note>
          </View>
        ) : null}
        <View style={styles.block}>
          <View style={styles.titleRow}>
            <Text style={[styles.label, { color: colors.onSurface }]}>Colours</Text>
            <Text style={[styles.value, { color: colors.onSurfaceTertiary }]}>{themeLabel(themeName)}</Text>
          </View>
          <View accessibilityRole="radiogroup" style={styles.swatches}>
            {[...paperNames, "Custom" as const].map((name) => (
              <ThemeSwatch
                key={name}
                name={themeLabel(name)}
                testID={`theme-${name}`}
                stripes={threeOf(name)}
                paper={name === "Custom" ? customTheme.background : papers[name].surface}
                own={name === "Custom"}
                on={themeName === name}
                onPress={() => setPaper(name)}
              />
            ))}
          </View>
        </View>
        {themeName === "Custom" ? (
          <Line
            label="Choose colours"
            testID="custom-colors-toggle"
            onPress={() => setEditColors((v) => !v)}
            right={<Ionicons name={editColors ? "chevron-up" : "chevron-down"} size={18} color={colors.onSurfaceTertiary} />}
          />
        ) : null}
        {themeName === "Custom" && editColors ? (
          <View style={{ paddingHorizontal: 16 }}>
            <CustomThemeEditor />
          </View>
        ) : null}
      </Card>
      <Card>
        <Segments
          label="Dark mode"
          sub="A black page and dimmer colours, in any colour theme. Match phone goes dark when your iPhone does. Widgets catch up the next time the app opens."
          testID="settings-dark"
          options={[
            { value: "off", label: "Off" },
            { value: "phone", label: "Match phone" },
            { value: "always", label: "Always" },
          ]}
          value={devicePrefs.dark_mode}
          onChange={(v) => void setDevicePrefs({ dark_mode: v })}
        />
        <PrefSwitch
          label="Liquid Glass"
          sub="See-through controls, cards, sheets and widgets. Real Liquid Glass in the app on iOS 26, a soft blur on older versions."
          pref="liquid_glass"
        />
      </Card>
      <Card>
        {skin === "banners" ? <PrefSwitch label="Tint the sky with the colours" pref="banner_theme_tint" /> : null}
        <PrefSwitch label="Moon, moonrise and moonset" pref="home_moon" />
        <PrefSwitch
          label="Sunrise and sunset"
          sub="Approximate times, worked out on your phone from your time zone's main city. Your location is never used."
          pref="home_sun"
        />
      </Card>
    </>
  );

  const remindersPage = settings && plan && (
    <>
      <Card>
        <SwitchLine
          label="Reminders"
          testID="settings-reminders-switch"
          value={settings.reminder_enabled}
          onChange={toggleReminders}
        />
        {settings.reminder_enabled ? (
          <View style={styles.block}>
            <View style={{ gap: 3 }}>
              <Text style={[styles.headline, { color: colors.onSurface }]}>
                {plan.quiet && plan.start !== plan.end
                  ? `Every ${every}, ${fmtClock(plan.end)} to ${fmtClock(plan.start)}`
                  : `Every ${every}, day and night`}
              </Text>
              <Note>About {remindersPerDay(plan)} a day. Each log restarts the countdown.</Note>
            </View>
            <DayStrip plan={plan} />
          </View>
        ) : null}
        {settings.reminder_enabled ? (
          <Segments
            label="Remind me every"
            testID="settings-interval"
            options={[
              ...INTERVALS,
              { value: OTHER, label: isPresetInterval ? "Other" : every, testID: "settings-interval-custom" },
            ]}
            value={isPresetInterval ? settings.reminder_interval_seconds : OTHER}
            onChange={(v) => {
              if (v !== OTHER) return setInterval(v);
              setCustomValue(String(settings.reminder_interval_seconds));
              setCustomOpen(true);
            }}
          />
        ) : null}
      </Card>
      {settings.reminder_enabled ? (
        <>
          <Card>
            <SwitchLine
              label="Pause while I sleep"
              testID="settings-quiet-switch"
              value={settings.quiet_hours_enabled}
              onChange={toggleQuiet}
            />
            {settings.quiet_hours_enabled ? (
              <Line
                label="From"
                value={fmtClock(settings.quiet_start_minutes)}
                testID="settings-quiet-start"
                onPress={() => {
                  setQuietValue(String(Math.floor(settings.quiet_start_minutes / 60)));
                  setQuietEdit("start");
                }}
              />
            ) : null}
            {settings.quiet_hours_enabled ? (
              <Line
                label="To"
                value={fmtClock(settings.quiet_end_minutes)}
                testID="settings-quiet-end"
                onPress={() => {
                  setQuietValue(String(Math.floor(settings.quiet_end_minutes / 60)));
                  setQuietEdit("end");
                }}
              />
            ) : null}
          </Card>
          <Card>
            <Segments
              label="Remind me with"
              testID="settings-style"
              options={STYLES}
              value={settings.reminder_style}
              onChange={setReminderStyleValue}
              sub={STYLE_NOTES[settings.reminder_style]}
            />
            {settings.reminder_style !== "banner" ? (
              <Segments
                label="Show the card"
                testID="settings-live-lead"
                options={LIVE_LEADS}
                value={lead}
                onChange={setLiveLead}
                sub={`${
                  lead === 0
                    ? "It appears when a reminder is due."
                    : `It appears ${lead} min before a reminder and counts down.`
                } A log closes it until the next one. Before iOS 26 it stays up all the time.`}
              />
            ) : null}
            {settings.reminder_style !== "live" ? (
              <SwitchLine
                label="Sound"
                sub="Off is fully silent: iOS ties the vibration to the sound."
                testID="settings-reminder-sound-switch"
                value={settings.reminder_sound}
                onChange={toggleReminderSound}
              />
            ) : null}
          </Card>
          {Platform.OS !== "web" ? (
            <Card>
              <Line label="Send a test" sub={TEST_NOTES[settings.reminder_style]} testID="settings-reminder-test" onPress={testReminder} />
              <Line label="Check reminders on this phone" testID="settings-reminder-check" onPress={runCheck} />
              {check ? (
                <View style={styles.block}>
                  <Note testID="settings-reminder-check-result" selectable>
                    {checkLines(check).join("\n")}
                  </Note>
                </View>
              ) : null}
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );

  const loggingPage = (
    <>
      <Card>
        <SwitchLine
          label="Advanced logging"
          testID="settings-advanced-switch"
          value={settings ? advanced : undefined}
          onChange={setAdvancedLogging}
          sub={
            advanced
              ? skin === "split"
                ? "Each side moves by itself. Drag the disc sideways for the balance, and up or down for how open your nose is."
                : "Each flag moves by itself: 20% left, 30% right."
              : "Pull one side and the other goes down. Turn this on to set each side by itself."
          }
        />
      </Card>
      <Card>
        <PrefSwitch label="Show a tip after a log" sub="One line that fades by itself. Ideas to try, not medical advice." pref="suggest_activity" />
        <SwitchLine
          label="Ask about mood and energy"
          sub="A log then opens a sheet for mood, energy, focus, tags and a note."
          testID="settings-mood-journaling-switch"
          value={settings?.mood_journaling}
          onChange={toggleMoodJournaling}
        />
        <SwitchLine
          label="Haptics"
          sub="A touch you can feel as you press, pull and log."
          testID="settings-haptics-switch"
          value={settings?.haptics_enabled}
          onChange={toggleHaptics}
        />
      </Card>
    </>
  );

  const widgetsPage = (
    <>
      {Platform.OS === "ios" ? (
        <Card>
          <Line
            label="Log without unlocking"
            sub="On a locked iPhone, iOS makes the widget and the card wait for Face ID, and no app can change that. These three do not wait."
            testID="settings-locked-row"
          />
          <Line
            icon="lock-closed-outline"
            label="Lock Screen corners"
            sub="Hold the Lock Screen, tap Customize, then Lock Screen. Take out the torch or the camera, tap the plus and search for AvirLog: Log Left in one corner, Log Right in the other. Then hold a corner to log. Needs iOS 18."
            testID="settings-locked-corners"
          />
          <Line
            icon="options-outline"
            label="Control Center"
            sub="Swipe down from the top right, hold an empty spot, tap Add a Control and search for AvirLog. If it does not open while locked, allow it in iPhone Settings, under Face ID & Passcode. Needs iOS 18."
            testID="settings-locked-controls"
          />
          <Line
            icon="notifications-outline"
            label="The reminder"
            sub="Hold the notification, then tap a side. Choose Notification or Both under Reminders. If it still asks for Face ID, open iPhone Settings, Notifications, AvirLog, and set Show Previews to Always."
            testID="settings-locked-reminder"
          />
        </Card>
      ) : null}
      <Card>
        <SwitchLine
          label="Buzz on widget taps"
          sub="iOS gives widgets no haptics, so AvirLog posts a “Logged” notification and takes it down a second later. Off: the widget still shows a check mark."
          testID="settings-tap-feedback-switch"
          value={settings?.widget_tap_feedback}
          onChange={toggleWidgetTapFeedback}
        />
      </Card>
      {Platform.OS === "ios" ? (
        <Card>
          <PrefSwitch
            label="Reminders on the watch"
            sub="Same interval and sleep hours as the phone. Open AvirLog on the watch once to allow them."
            pref="watch_reminders"
            after={() => void resyncWatch()}
          />
          {devicePrefs.watch_reminders ? (
            <PrefSwitch label="Sound on the watch" pref="watch_sound" after={() => void resyncWatch()} />
          ) : null}
          {devicePrefs.watch_reminders ? (
            <Segments
              label="Tap on the wrist"
              testID="settings-watch-haptic"
              options={[
                { value: "soft", label: "Soft" },
                { value: "medium", label: "Medium" },
                { value: "strong", label: "Strong" },
              ]}
              value={devicePrefs.watch_haptic}
              onChange={(v) => void setDevicePrefs({ watch_haptic: v }).then(resyncWatch)}
            />
          ) : null}
          {devicePrefs.watch_reminders ? (
            <Segments
              label="How many taps"
              testID="settings-watch-buzzes"
              options={[
                { value: 1, label: "1" },
                { value: 2, label: "2" },
                { value: 3, label: "3" },
              ]}
              value={devicePrefs.watch_buzzes}
              onChange={(v) => void setDevicePrefs({ watch_buzzes: v }).then(resyncWatch)}
              sub="The first tap is the watch's own and follows its Sounds & Haptics settings."
            />
          ) : null}
        </Card>
      ) : null}
    </>
  );

  const insightsPage = (
    <Card>
      <PrefSwitch label="Mood, energy and focus charts" pref="insights_show_scores" />
      <PrefSwitch label="Moon panel" pref="lunar_panel" />
    </Card>
  );

  const google = user?.auth_provider === "google";
  const youPage = (
    <>
      {!ACCOUNTS_ENABLED ? (
        <Card>
          <Line label="On this phone" sub="Your logs and settings are saved on this phone only." testID="settings-local-row" />
        </Card>
      ) : user ? (
        <Card>
          <Line label={user.email} value={google ? "Google" : "Email"} testID="settings-email-row" />
          {user.email_verified ? (
            <Line label="Email" value="Verified" testID="settings-verified-row" />
          ) : (
            <Line
              label="Verify email"
              testID="settings-verify-row"
              onPress={() => {
                setVerifyError(null);
                setVerifyCode("");
                setVerifyOpen(true);
              }}
            />
          )}
          {!google ? (
            <Line
              label="Change password"
              testID="settings-change-password-row"
              onPress={() => {
                setPwError(null);
                setCurrentPw("");
                setNextPw("");
                setPwOpen(true);
              }}
            />
          ) : null}
        </Card>
      ) : (
        <Card>
          <Line
            label="Sign in to sync"
            sub="Your logs are saved on this phone. Sign in to back them up and see them on your other devices."
            testID="settings-signin-row"
            onPress={() => router.push("/login")}
          />
        </Card>
      )}
      <Card>
        <Line label="Notes on the breath" testID="settings-learn-row" onPress={() => router.push("/learn")} />
        <Line label="Theory and evidence" testID="settings-theory-row" onPress={() => router.push("/theory")} />
        <Line
          label="Show the welcome again"
          testID="settings-replay-onboarding-row"
          onPress={async () => {
            await resetOnboarding();
            router.replace("/onboarding");
          }}
        />
      </Card>
      <Card>
        <Line
          label="Export data"
          testID="settings-export-row"
          onPress={exportData}
          right={exporting ? <ActivityIndicator size="small" color={colors.onSurface} /> : undefined}
        />
        <Line label="Privacy policy" testID="settings-privacy-row" onPress={() => router.push("/privacy")} />
        <Line label="Help and contact" testID="settings-support-row" onPress={() => void Linking.openURL(SUPPORT_URL).catch(() => {})} />
        {RESEARCH_ENABLED ? (
          <>
            <SwitchLine
              label="Contribute to breath research"
              testID="settings-research-switch"
              value={settings?.research_consent}
              onChange={toggleResearchConsent}
            />
            <View style={styles.block}>
              <Note>
                Optional, off by default, and only used if you have an account. When on, these fields of your logs may be included in a research dataset under a pseudonymous ID: nostril side, blend, how open each side was, mood, energy and focus scores, date, hour, timezone offset and time recorded. Your email, name, account ID, notes and tags are never included. Turn it off any time: later exports leave you out, but copies a researcher already downloaded cannot be recalled.
              </Note>
            </View>
          </>
        ) : null}
      </Card>
      {ACCOUNTS_ENABLED && user ? (
        <Card>
          <Line label="Sign out" testID="settings-signout-row" onPress={() => signOut()} />
          <Line label="Sign out everywhere" testID="settings-signout-all-row" onPress={signOutAll} />
          <Line label="Delete account" testID="settings-delete-account-row" onPress={() => setDeleteOpen(true)} danger />
        </Card>
      ) : null}
      <Card>
        <Line label={buildStamp()} sub={`This build: ${CODE_REVISION_NOTE}.`} testID="settings-build-row" />
      </Card>
    </>
  );

  const pages: Record<Page, React.ReactNode> = {
    look: lookPage,
    reminders: remindersPage,
    logging: loggingPage,
    widgets: widgetsPage,
    insights: insightsPage,
    you: youPage,
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]} {...(page ? edgeSwipe.panHandlers : null)}>
      <Glow />
      {page ? (
        <Pressable
          testID="settings-back"
          accessibilityRole="button"
          accessibilityLabel="Back to Settings"
          onPress={() => open(null)}
          style={[styles.back, { paddingTop: insets.top + 12 }]}
        >
          <Ionicons name="chevron-back" size={24} color={colors.onSurface} />
          <Text accessibilityRole="header" style={[styles.backTitle, { color: colors.onSurface }]}>
            {page === "widgets" && Platform.OS !== "ios" ? "Widgets" : PAGE_TITLES[page]}
          </Text>
        </Pressable>
      ) : (
        <ScreenHeader index="05" title="Settings" topInset={insets.top} />
      )}

      <ScrollView
        ref={scroll}
        onScroll={(e) => {
          if (!page) listAt.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={64}
        contentContainerStyle={[styles.scroll, { width: cardWidth + 32, paddingBottom: barSpace + 10 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* A page slides in from the right; with Reduce Motion it just appears. */}
        <Animated.View key={page ?? "list"} entering={(page ? FadeInRight : FadeIn).duration(180).reduceMotion(ReduceMotion.System)}>
          {page ? pages[page] : list}
        </Animated.View>
      </ScrollView>

      <Sheet visible={customOpen} onClose={() => setCustomOpen(false)} title="Custom interval">
        <Text style={[styles.sheetLabel, { color: colors.onSurfaceTertiary }]}>
          Seconds between reminders (5–86400)
        </Text>
        <TextInput
          testID="settings-custom-interval-input"
          style={[
            styles.customInput,
            { backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderColor: colors.border },
          ]}
          keyboardType="number-pad"
          value={customValue}
          onChangeText={setCustomValue}
          placeholder="120"
          placeholderTextColor={colors.onSurfaceTertiary}
        />
        <Pressable
          testID="settings-custom-interval-save"
          onPress={saveCustom}
          style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.onBrandPrimary }]}>Save</Text>
        </Pressable>
      </Sheet>

      <Sheet
        visible={!!quietEdit}
        onClose={() => setQuietEdit(null)}
        title={quietEdit === "start" ? "Sleep starts at" : "Sleep ends at"}
      >
        <Text style={[styles.sheetLabel, { color: colors.onSurfaceTertiary }]}>Hour of day (0–23)</Text>
        <TextInput
          testID="settings-quiet-input"
          style={[
            styles.customInput,
            { backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderColor: colors.border },
          ]}
          keyboardType="number-pad"
          value={quietValue}
          onChangeText={setQuietValue}
          placeholder="22"
          placeholderTextColor={colors.onSurfaceTertiary}
        />
        <Pressable
          testID="settings-quiet-save"
          onPress={saveQuiet}
          style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.onBrandPrimary }]}>Save</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={pwOpen} onClose={() => setPwOpen(false)} title="Change password">
        <TextInput
          testID="settings-current-password-input"
          accessibilityLabel="Current password"
          style={[
            styles.customInput,
            { backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderColor: colors.border },
          ]}
          secureTextEntry
          autoCapitalize="none"
          value={currentPw}
          onChangeText={setCurrentPw}
          placeholder="Current password"
          placeholderTextColor={colors.onSurfaceTertiary}
        />
        <TextInput
          testID="settings-new-password-input"
          accessibilityLabel="New password"
          style={[
            styles.customInput,
            { backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderColor: colors.border },
          ]}
          secureTextEntry
          autoCapitalize="none"
          value={nextPw}
          onChangeText={setNextPw}
          placeholder="New password (at least 8 characters)"
          placeholderTextColor={colors.onSurfaceTertiary}
        />
        {pwError && (
          <Text testID="settings-password-error" style={[styles.sheetLabel, { color: colors.error }]}>
            {pwError}
          </Text>
        )}
        <Pressable
          testID="settings-password-save"
          accessibilityRole="button"
          accessibilityLabel="Change password"
          onPress={savePassword}
          disabled={busy}
          style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary, opacity: busy ? 0.7 : 1 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.onBrandPrimary }]}>Change password</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={verifyOpen} onClose={() => setVerifyOpen(false)} title="Verify your email">
        <Text style={[styles.sheetLabel, { color: colors.onSurfaceTertiary }]}>
          Enter the 6-digit code we emailed you.
        </Text>
        <TextInput
          testID="settings-verify-code-input"
          accessibilityLabel="6-digit code"
          style={[
            styles.customInput,
            { backgroundColor: colors.surfaceTertiary, color: colors.onSurface, borderColor: colors.border },
          ]}
          keyboardType="number-pad"
          maxLength={6}
          value={verifyCode}
          onChangeText={setVerifyCode}
          placeholder="123456"
          placeholderTextColor={colors.onSurfaceTertiary}
        />
        {verifyError && (
          <Text testID="settings-verify-error" style={[styles.sheetLabel, { color: colors.error }]}>
            {verifyError}
          </Text>
        )}
        <Pressable
          testID="settings-verify-save"
          accessibilityRole="button"
          accessibilityLabel="Verify email"
          onPress={submitVerifyCode}
          disabled={busy}
          style={[styles.primaryBtn, { backgroundColor: colors.brandPrimary, opacity: busy ? 0.7 : 1 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.onBrandPrimary }]}>Verify</Text>
        </Pressable>
        <Pressable
          testID="settings-verify-resend"
          accessibilityRole="button"
          accessibilityLabel="Resend code"
          onPress={resendCode}
          style={styles.cancelBtn}
        >
          <Text style={[styles.cancelText, { color: colors.onSurfaceTertiary }]}>Resend code</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete account?">
        <Text style={[styles.sheetLabel, { color: colors.onSurfaceTertiary }]}>
          All of your logs and settings will be permanently removed. This cannot be undone.
        </Text>
        <Pressable
          testID="confirm-delete-account-button"
          onPress={confirmDeleteAccount}
          disabled={busy}
          style={[styles.primaryBtn, { backgroundColor: colors.error, opacity: busy ? 0.7 : 1 }]}
        >
          {busy ? (
            <ActivityIndicator color={colors.onError} />
          ) : (
            <Text style={[styles.primaryBtnText, { color: colors.onError }]}>Delete my account</Text>
          )}
        </Pressable>
        <Pressable
          testID="cancel-delete-account-button"
          onPress={() => setDeleteOpen(false)}
          style={styles.cancelBtn}
        >
          <Text style={[styles.cancelText, { color: colors.onSurfaceTertiary }]}>Cancel</Text>
        </Pressable>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, alignSelf: "center" },
  back: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 14, paddingBottom: 14 },
  backTitle: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 40, letterSpacing: -0.4 },
  block: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  choices: { flexDirection: "row", gap: 12 },
  swatches: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginHorizontal: -4, rowGap: 6 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontFamily: fonts.medium, fontSize: 16 },
  value: { fontFamily: fonts.regular, fontSize: 14 },
  headline: { fontFamily: fonts.semibold, fontSize: 19, letterSpacing: -0.2 },
  sheetLabel: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginBottom: spacing.lg },
  customInput: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.regular,
    fontSize: 16,
    marginBottom: spacing.lg,
  },
  primaryBtn: {
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 16 },
  cancelBtn: { height: 44, alignItems: "center", justifyContent: "center", marginTop: spacing.xs },
  cancelText: { fontFamily: fonts.medium, fontSize: 14 },
});
