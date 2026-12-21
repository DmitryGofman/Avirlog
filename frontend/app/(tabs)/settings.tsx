import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FlagArt } from "@/src/components/FlagArt";
import { useTabBarSpace } from "@/src/components/TabBar";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { FlagsArt, SplitArt } from "@/src/components/SkinArt";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { api } from "@/src/lib/api";
import { ACCOUNTS_ENABLED } from "@/src/lib/config";
import {
  cancelReminders,
  disableReminders,
  ensurePermission,
  REMINDER_STYLES,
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
import { resyncWatch } from "@/src/lib/watchBridge";
import { papers, paperNames , fonts, radius, spacing } from "@/src/theme/theme";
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
    waiting: "booked, waiting to appear",
    counting: "showing, counting down",
    due: "showing, due now",
  };
  return [
    `Notifications: ${c.permission} · banners ${yesNo(c.banners)} · sounds ${yesNo(c.sounds)}`,
    c.booked
      ? `Booked: ${c.booked} · next ${clock(c.nextAt)} · last ${clock(c.lastAt)}`
      : "Booked: none",
    `Live Activity card: ${card[c.card]}`,
    `Checked at ${clock(Date.now())}`,
  ];
}

const LIVE_LEADS: { label: string; value: DevicePrefs["live_lead_minutes"] }[] = [
  { label: "When due", value: 0 },
  { label: "2 min before", value: 2 },
  { label: "5 min before", value: 5 },
  { label: "10 min before", value: 10 },
];

const INTERVALS = [
  { label: "30 sec", value: 30 },
  { label: "1 min", value: 60 },
  { label: "5 min", value: 300 },
  { label: "15 min", value: 900 },
  { label: "1 hour", value: 3600 },
];

function fmtInterval(sec: number): string {
  if (sec < 60) return `${sec} sec`;
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  return `${Math.round(sec / 3600)} hr`;
}

function fmtClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface RowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  right?: React.ReactNode;
  onPress?: () => void;
  testID: string;
  danger?: boolean;
}

interface SectionProps {
  title: string;
  children: React.ReactNode;
}

// Keep these at module scope so a settings change does not remount active switches.
function Row({ icon, label, right, onPress, testID, danger }: RowProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed && onPress ? 0.7 : 1 }]}
    >
      <View style={[styles.rowIcon,  { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name={icon} size={16} color={danger ? colors.error : colors.onBrandTertiary} />
      </View>
      <Text style={[styles.rowLabel, { color: danger ? colors.error : colors.onSurface }]}>
        {label}
      </Text>
      <View style={styles.rowRight}>{right}</View>
    </Pressable>
  );
}

// A switch row bound to one on-device preference.
// One picture to choose, with its name under it.
function PictureChoice({
  label,
  on,
  onPress,
  testID,
  children,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.choice, { borderColor: on ? colors.onSurface : colors.border, borderWidth: on ? 2 : 1, padding: on ? 10 : 11 }]}
    >
      <View pointerEvents="none" style={{ height: 116, justifyContent: "center", overflow: "hidden" }}>
        {children}
      </View>
      <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 14, color: colors.onSurface }}>{label}</Text>
    </Pressable>
  );
}

function PrefSwitch({
  icon,
  label,
  pref,
  after,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  pref:
    | "banner_theme_tint"
    | "suggest_activity"
    | "watch_reminders"
    | "watch_sound"
    | "insights_show_scores"
    | "lunar_panel"
    | "home_moon"
    | "home_sun";
  after?: () => void;
}) {
  const { colors } = useTheme();
  const prefs = useDevicePrefs();
  return (
    <Row
      icon={icon}
      label={label}
      testID={`settings-${pref}-row`}
      right={
        <Switch
          testID={`settings-${pref}-switch`}
          value={prefs[pref]}
          onValueChange={(v) => void setDevicePrefs({ [pref]: v } as Partial<DevicePrefs>).then(after)}
          trackColor={{ false: colors.border, true: colors.brand }}
          thumbColor="#FFFFFF"
        />
      }
    />
  );
}

// A row of two or three choices, one selected.
function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  testID,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { paddingVertical: 10 }]}>
      <Text style={[styles.rowLabel, { color: colors.onSurface }]}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {options.map(([v, name]) => {
          const on = v === value;
          return (
            <Pressable
              key={String(v)}
              testID={`${testID}-${v}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(v)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: on ? colors.onSurface : colors.border,
                backgroundColor: on ? colors.onSurface : "transparent",
              }}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: on ? colors.surface : colors.onSurface }}>
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Section({ title, children }: SectionProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle,  { color: colors.onSurfaceTertiary }]}>{title}</Text>
      <View style={[styles.sectionCard,  { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
        {children}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { colors, themeName, setPaper, skin, setSkin, cloth, look } = useTheme();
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

  // Off / linked / each side. Selecting Off keeps the last style, so
  // turning advanced back on restores the control you had.
  const setAdvancedMode = (mode: "off" | "blend" | "pad") => {
    if (!settings) return;
    persist({
      ...settings,
      advanced_logging: mode !== "off",
      ...(mode !== "off" ? { advanced_style: mode } : {}),
    });
    // Flip the widget + Live Activity between preset-blend and Left/Right/Both.
    // Both advanced forms use the presets there — a pad needs a full screen.
    setWidgetAdvanced(mode !== "off");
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
    try {
      setCheck(await reminderCheck());
    } catch {
      showToast("Could not read the reminders", "error");
    }
  };
  const testReminder = async () => {
    if (!settings) return;
    await sendTestReminder(settings).catch(() => {});
    showToast("Test reminder in 5 seconds. Leave the app to see it as you normally would.");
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

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <ScreenHeader index="05" title="Settings" topInset={insets.top} />

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: barSpace + 10 }]} showsVerticalScrollIndicator={false}>
        <Section title="Skin">
          <View style={styles.choices}>
            {(
              [
                ["banners", "Flags"],
                ["split", "Split"],
              ] as const
            ).map(([value, name]) => (
              <PictureChoice key={value} testID={`skin-${value}`} label={name} on={skin === value} onPress={() => setSkin(value)}>
                {value === "split" ? (
                  <SplitArt width={132} height={104} look={look} stacked={devicePrefs.split_stacked} />
                ) : (
                  <FlagsArt height={104} look={look} cloth={cloth} />
                )}
              </PictureChoice>
            ))}
          </View>
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary }]}>
            The widgets, the Lock Screen card and the watch wear the same skin.
          </Text>
          {skin === "banners" ? (
            <>
              <Text style={[styles.rowLabel, styles.choiceTitle, { color: colors.onSurface }]}>Cloth</Text>
              <View style={styles.choices}>
                {CLOTHS.map((c) => (
                  <PictureChoice
                    key={c.id}
                    testID={`cloth-${c.id}`}
                    label={c.name}
                    on={cloth === c.id}
                    onPress={() => void setDevicePrefs({ flag_cloth: c.id })}
                  >
                    <View style={{ width: 42, height: 116 }}>
                      <FlagArt side="left" cloth={c.id} hue={lookFor(themeName, c.id, customTheme).flags.left} words={false} />
                    </View>
                  </PictureChoice>
                ))}
              </View>
              <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary }]}>
                {CLOTHS.find((c) => c.id === cloth)?.about}.
              </Text>
              <PrefSwitch icon="color-palette-outline" label="Tint the valley with the colour theme" pref="banner_theme_tint" />
            </>
          ) : (
            <>
              <Text style={[styles.rowLabel, styles.choiceTitle, { color: colors.onSurface }]}>Layout</Text>
              <View style={styles.choices}>
                {([false, true] as const).map((stacked) => (
                  <PictureChoice
                    key={String(stacked)}
                    testID={stacked ? "split-stacked" : "split-beside"}
                    label={stacked ? "Up and down" : "Side by side"}
                    on={devicePrefs.split_stacked === stacked}
                    onPress={() => void setDevicePrefs({ split_stacked: stacked })}
                  >
                    <SplitArt width={84} height={104} look={look} stacked={stacked} />
                  </PictureChoice>
                ))}
              </View>
              <View style={{ height: spacing.lg }} />
            </>
          )}
        </Section>

        <Section title="Color theme">
          {paperNames.map((name,i)=>{
            const paper=papers[name];
            const own=lookFor(name,cloth,customTheme);
            const three=skin==="split"?own.split:{left:own.flags.left.top,both:own.flags.both.top,right:own.flags.right.top};
            return <Pressable key={name} accessibilityRole="radio" accessibilityState={{checked:themeName===name}}
              testID={`theme-${name}`} onPress={()=>setPaper(name)}
              style={[styles.row,{borderTopWidth:i?1:0,borderColor:colors.divider}]}>
              <View style={{flexDirection:"row",padding:6,backgroundColor:paper.surface,borderColor:colors.border,borderWidth:1,borderRadius:radius.sm}}>
                {[three.left,three.both,three.right].map(color=>
                  <View key={color} style={{width:19,height:19,borderRadius:10,backgroundColor:color}}/>)}
              </View>
              <Text style={[styles.rowLabel,{color:colors.onSurface}]}>{themeLabel(name)}</Text>
              <Ionicons name={themeName===name?"checkmark-circle":"ellipse-outline"} size={22} color={colors.onSurface}/>
            </Pressable>;
          })}
        <Pressable accessibilityRole="radio" accessibilityState={{checked:themeName==="Custom"}}
            testID="theme-Custom" onPress={()=>setPaper("Custom")}
            style={[styles.row,{borderTopWidth:1,borderColor:colors.divider}]}>
            <View style={{flexDirection:"row",padding:6,backgroundColor:customTheme.background,borderColor:colors.border,borderWidth:1,borderRadius:radius.sm}}>
              {(skin==="split"?[customTheme.splitLeft,customTheme.splitBoth,customTheme.splitRight]:[customTheme.flagLeft,customTheme.flagBoth,customTheme.flagRight]).map((color,i)=>
                <View key={i} style={{width:19,height:19,borderRadius:10,backgroundColor:color}}/>)}
            </View>
            <Text style={[styles.rowLabel,{color:colors.onSurface}]}>Custom</Text>
            <Ionicons name={themeName==="Custom"?"checkmark-circle":"ellipse-outline"} size={22} color={colors.onSurface}/>
          </Pressable>
          {themeName==="Custom" && (
            <Pressable testID="custom-colors-toggle" accessibilityRole="button"
              accessibilityState={{expanded:editColors}} onPress={()=>setEditColors(v=>!v)}
              style={[styles.row,{borderTopWidth:1,borderColor:colors.divider}]}>
              <Ionicons name="color-palette-outline" size={20} color={colors.onSurface}/>
              <Text style={[styles.rowLabel,{color:colors.onSurface}]}>Choose colours</Text>
              <Ionicons name={editColors?"chevron-up":"chevron-down"} size={20} color={colors.onSurfaceTertiary}/>
            </Pressable>
          )}
          {themeName==="Custom" && editColors && <CustomThemeEditor/>}
        </Section>

        <Section title="Sky">
          <PrefSwitch icon="moon-outline" label="Moon, moonrise and moonset" pref="home_moon" />
          <PrefSwitch icon="sunny-outline" label="Sunrise and sunset" pref="home_sun" />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary }]}>
            Shown at the top of the Log screen, beside the book. The times are approximate: they are worked out on your device from your time
            zone&apos;s main city, with no location access. The valley follows the same
            sunrise and sunset.
          </Text>
        </Section>

        <Section title="Account">
          {!ACCOUNTS_ENABLED ? (
            <>
              <Row icon="phone-portrait-outline" label="On this device" testID="settings-local-row" />
              <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
                Your logs and settings are saved on this device.
              </Text>
            </>
          ) : user ? (
            <>
              <Row
                icon="person-outline"
                label={user.email}
                testID="settings-email-row"
                right={
                  <Text style={[styles.providerText, { color: colors.onSurfaceTertiary }]}>
                    {user.auth_provider === "google" ? "Google" : "Email"}
                  </Text>
                }
              />
              <View style={[styles.divider, { backgroundColor: colors.divider }]} />
              {user.email_verified ? (
                <Row
                  icon="checkmark-circle-outline"
                  label="Email verified"
                  testID="settings-verified-row"
                  right={<Text style={[styles.providerText, { color: colors.onSurfaceTertiary }]}>Verified</Text>}
                />
              ) : (
                <Row
                  icon="mail-unread-outline"
                  label="Verify email"
                  testID="settings-verify-row"
                  onPress={() => {
                    setVerifyError(null);
                    setVerifyCode("");
                    setVerifyOpen(true);
                  }}
                  right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
                />
              )}
              {user.auth_provider !== "google" && (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                  <Row
                    icon="key-outline"
                    label="Change password"
                    testID="settings-change-password-row"
                    onPress={() => {
                      setPwError(null);
                      setCurrentPw("");
                      setNextPw("");
                      setPwOpen(true);
                    }}
                    right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
                  />
                </>
              )}
            </>
          ) : (
            <>
              <Row
                icon="cloud-upload-outline"
                label="Sign in to sync"
                testID="settings-signin-row"
                onPress={() => router.push("/login")}
                right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
              />
              <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
                Your logs are saved on this device. Sign in to back them up to your account and sync across
                devices.
              </Text>
            </>
          )}
        </Section>

        <Section title="After a log">
          <PrefSwitch icon="bulb-outline" label="Show a tip after a log" pref="suggest_activity" />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            A one-line tip appears at the bottom after a log and fades on its own.
            Suggestions to try, not medical advice; the fuller picture is in the Breath
            guide.
          </Text>
        </Section>

        <Section title="Insights">
          <PrefSwitch icon="stats-chart-outline" label="Mood, energy and focus charts" pref="insights_show_scores" />
          <PrefSwitch icon="moon-outline" label="Moon panel" pref="lunar_panel" />
        </Section>

        <Section title="Journaling">
          <Row
            icon="heart-outline"
            label="Mood journaling"
            testID="settings-mood-journaling-row"
            right={
              settings ? (
                <Switch
                  testID="settings-mood-journaling-switch"
                  value={settings.mood_journaling}
                  onValueChange={toggleMoodJournaling}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color={colors.brand} />
              )
            }
          />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            When on, logging a nostril opens a sheet to add mood, energy, focus, tags and a note. When
            off, AvirLog stays minimal — one tap logs which nostril is active.
          </Text>
        </Section>

        <Section title="Logging">
          <Row
            icon="swap-horizontal-outline"
            label="Advanced logging"
            testID="settings-advanced-logging-row"
            right={!settings ? <ActivityIndicator size="small" color={colors.brand} /> : undefined}
          />
          {settings && (
            <View style={styles.intervalRow}>
              {(
                [
                  { value: "off", label: "Off" },
                  { value: "blend", label: "Linked" },
                  { value: "pad", label: "Each side" },
                ] as const
              ).map((m) => {
                const current = !settings.advanced_logging
                  ? "off"
                  : (settings.advanced_style ?? "blend");
                const selected = current === m.value;
                return (
                  <Pressable
                    key={m.value}
                    testID={`settings-advanced-${m.value}`}
                    onPress={() => setAdvancedMode(m.value)}
                    style={[
                      styles.intervalPill,
                      {
                        backgroundColor: selected ? colors.surfaceInverse : colors.surfaceTertiary,
                        borderColor: selected ? colors.surfaceInverse : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.intervalText,
                        { color: selected ? colors.onSurfaceInverse : colors.onSurfaceTertiary },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            {!settings || !settings.advanced_logging
              ? "Off keeps the one-tap Left / Right / Both. Linked records the balance between the sides. Each side records how open each one is."
              : settings.advanced_style === "pad"
                ? "The sides come apart, so a blocked nose can be logged as 20% left, 30% right. On Flags you pull each flag by itself. On Split you also drag the disc the other way, for how open your nose is overall. Reminders and widgets use preset percentages."
                : "The two sides always add up to 100%, for example 70% right, 30% left. On Flags you pull one flag down and the other goes up; on Split you drag the line between the sides. Reminders and widgets use preset percentages."}
          </Text>
        </Section>

        <Section title="Feedback">
          <Row
            icon="pulse-outline"
            label="Haptics"
            testID="settings-haptics-row"
            right={
              settings ? (
                <Switch
                  testID="settings-haptics-switch"
                  value={settings.haptics_enabled}
                  onValueChange={toggleHaptics}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color={colors.brand} />
              )
            }
          />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            Vibration inside the app: a tap when your finger lands on a log button, a
            firmer one once the log is saved, and a light tick for each step as you drag
            a blend — so a blend can be set without watching the screen.
          </Text>

          <Row
            icon="volume-medium-outline"
            label="Reminder sound"
            testID="settings-reminder-sound-row"
            right={
              settings ? (
                <Switch
                  testID="settings-reminder-sound-switch"
                  value={settings.reminder_sound}
                  onValueChange={toggleReminderSound}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color={colors.brand} />
              )
            }
          />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            Off means reminders arrive silently — the banner still appears on the Lock
            Screen, but nothing sounds and nothing vibrates. iOS ties a notification&apos;s
            vibration to its alert tone, so the two can&apos;t be separated.
          </Text>

          <Row
            icon="phone-portrait-outline"
            label="Buzz on widget taps"
            testID="settings-tap-feedback-row"
            right={
              settings ? (
                <Switch
                  testID="settings-tap-feedback-switch"
                  value={settings.widget_tap_feedback}
                  onValueChange={toggleWidgetTapFeedback}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color={colors.brand} />
              )
            }
          />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            Widget and Live Activity buttons run outside the app, where iOS gives them no
            haptic of their own. To make a tap felt, AvirLog posts a one-line “Logged”
            notification and takes it down a second later — that alert is what buzzes the
            phone. Off means silent taps; the tile still flips to LOGGED ✓.
          </Text>
        </Section>

        {Platform.OS === "ios" && (
          <Section title="Apple Watch">
            <PrefSwitch
              icon="watch-outline"
              label="Reminders on the watch"
              pref="watch_reminders"
              after={() => void resyncWatch()}
            />
            <PrefSwitch icon="volume-low-outline" label="Sound" pref="watch_sound" after={() => void resyncWatch()} />
            <Choice
              label="Tap"
              testID="settings-watch-haptic"
              options={[["soft", "Soft"], ["medium", "Medium"], ["strong", "Strong"]] as const}
              value={devicePrefs.watch_haptic}
              onChange={(v) => void setDevicePrefs({ watch_haptic: v }).then(resyncWatch)}
            />
            <Choice
              label="Buzzes"
              testID="settings-watch-buzzes"
              options={[[1, "1"], [2, "2"], [3, "3"]] as const}
              value={devicePrefs.watch_buzzes}
              onChange={(v) => void setDevicePrefs({ watch_buzzes: v }).then(resyncWatch)}
            />
            <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
              The watch follows the reminder interval and sleep hours set under Reminders,
              and books the reminders itself, so your wrist is tapped even while you are
              using the iPhone. Open AvirLog on the watch once to allow its notifications.
              The tap style and extra buzzes play when the reminder appears on the watch
              face; the first tap is the watch&apos;s own and follows its Sounds &amp; Haptics
              settings.
            </Text>
          </Section>
        )}

        <Section title="About">
          <Row
            icon="information-circle-outline"
            label={buildStamp()}
            testID="settings-build-row"
          />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            This build: {CODE_REVISION_NOTE}. The version stays 1.0.0 between
            TestFlight builds, so check the code marker to confirm an update
            actually installed.
          </Text>
        </Section>

        <Section title="Learn">
          <Row
            icon="sparkles-outline"
            label="Show the welcome again"
            testID="settings-replay-onboarding-row"
            onPress={async () => {
              await resetOnboarding();
              router.replace("/onboarding");
            }}
            right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
          />
          <Row
            icon="flask-outline"
            label="Theory & evidence"
            testID="settings-theory-row"
            onPress={() => router.push("/theory")}
            right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
          />
          <Row
            icon="book-outline"
            label="Swara Yoga guide"
            testID="settings-learn-row"
            onPress={() => router.push("/learn")}
            right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
          />
        </Section>

        <Section title="Reminders">
          <Row
            icon="notifications-outline"
            label="Enable reminders"
            testID="settings-reminders-row"
            right={
              settings ? (
                <Switch
                  testID="settings-reminders-switch"
                  value={settings.reminder_enabled}
                  onValueChange={toggleReminders}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color={colors.brand} />
              )
            }
          />
          {settings?.reminder_enabled && (
            <View style={styles.intervalWrap}>
              <Text style={[styles.reminderSub, { color: colors.onSurfaceTertiary }]}>Every</Text>
              <View style={styles.intervalRow}>
                {INTERVALS.map((i) => {
                  const selected = settings.reminder_interval_seconds === i.value;
                  return (
                    <Pressable
                      key={i.value}
                      testID={`settings-interval-${i.value}`}
                      onPress={() => setInterval(i.value)}
                      style={[
                        styles.intervalPill,
                        {
                          backgroundColor: selected ? colors.surfaceInverse : colors.surfaceTertiary,
                          borderColor: selected ? colors.surfaceInverse : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.intervalText,
                          { color: selected ? colors.onSurfaceInverse : colors.onSurfaceTertiary },
                        ]}
                      >
                        {i.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  testID="settings-interval-custom"
                  onPress={() => {
                    setCustomValue(String(settings.reminder_interval_seconds));
                    setCustomOpen(true);
                  }}
                  style={[
                    styles.intervalPill,
                    {
                      backgroundColor: !isPresetInterval ? colors.surfaceInverse : colors.surfaceTertiary,
                      borderColor: !isPresetInterval ? colors.surfaceInverse : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.intervalText,
                      { color: !isPresetInterval ? colors.onSurfaceInverse : colors.onSurfaceTertiary },
                    ]}
                  >
                    {!isPresetInterval ? fmtInterval(settings.reminder_interval_seconds) : "Custom"}
                  </Text>
                </Pressable>
              </View>

              {/* Alert style — which of the two prompts you actually get */}
              <Text style={[styles.reminderSub, { color: colors.onSurfaceTertiary, marginTop: spacing.md }]}>
                Alert style
              </Text>
              <View style={styles.intervalRow}>
                {REMINDER_STYLES.map((s) => {
                  const selected = settings.reminder_style === s.value;
                  return (
                    <Pressable
                      key={s.value}
                      testID={`settings-style-${s.value}`}
                      onPress={() => setReminderStyleValue(s.value)}
                      style={[
                        styles.intervalPill,
                        {
                          backgroundColor: selected ? colors.surfaceInverse : colors.surfaceTertiary,
                          borderColor: selected ? colors.surfaceInverse : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.intervalText,
                          { color: selected ? colors.onSurfaceInverse : colors.onSurfaceTertiary },
                        ]}
                      >
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary }]}>
                {settings.reminder_style === "banner"
                  ? "Only the notification — it buzzes, and holding it reveals the log buttons. No Live Activity or Dynamic Island."
                  : settings.reminder_style === "live"
                    ? "Only the Live Activity — a countdown card on the Lock Screen and in the Dynamic Island, with the log buttons on it. It is silent: iOS never buzzes for a Live Activity, so choose Both to feel each reminder."
                    : "Both — the Live Activity counts down on the Lock Screen and in the Dynamic Island, and the notification buzzes when it is due. Log on the card or the widget and it shows Logged, then closes until the next check is near."}
              </Text>

              {settings.reminder_style !== "banner" && (
                <>
                  <Text style={[styles.reminderSub, { color: colors.onSurfaceTertiary, marginTop: spacing.md }]}>
                    Show the card
                  </Text>
                  <View style={styles.intervalRow}>
                    {LIVE_LEADS.map((l) => {
                      const selected = devicePrefs.live_lead_minutes === l.value;
                      return (
                        <Pressable
                          key={l.value}
                          testID={`settings-live-lead-${l.value}`}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          onPress={() => setLiveLead(l.value)}
                          style={[
                            styles.intervalPill,
                            {
                              backgroundColor: selected ? colors.surfaceInverse : colors.surfaceTertiary,
                              borderColor: selected ? colors.surfaceInverse : colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.intervalText,
                              { color: selected ? colors.onSurfaceInverse : colors.onSurfaceTertiary },
                            ]}
                          >
                            {l.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary }]}>
                    After you log, the card closes. It comes back by itself this long before the next
                    reminder and counts down to it. Needs iOS 26; on older iPhones the card stays up
                    between reminders. If you log from a notification button, the next card is set
                    when you next open AvirLog.
                  </Text>
                </>
              )}

              {Platform.OS !== "web" && (
                <>
                  <Text style={[styles.reminderSub, { color: colors.onSurfaceTertiary, marginTop: spacing.md }]}>
                    Reminder check
                  </Text>
                  <View style={styles.intervalRow}>
                    <Pressable
                      testID="settings-reminder-check"
                      accessibilityRole="button"
                      onPress={runCheck}
                      style={[styles.intervalPill, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}
                    >
                      <Text style={[styles.intervalText, { color: colors.onSurface }]}>Check now</Text>
                    </Pressable>
                    <Pressable
                      testID="settings-reminder-test"
                      accessibilityRole="button"
                      onPress={testReminder}
                      style={[styles.intervalPill, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}
                    >
                      <Text style={[styles.intervalText, { color: colors.onSurface }]}>Send a test</Text>
                    </Pressable>
                  </View>
                  {check && (
                    <Text
                      testID="settings-reminder-check-result"
                      selectable
                      style={[styles.reminderHint, { color: colors.onSurfaceSecondary }]}
                    >
                      {checkLines(check).join("\n")}
                    </Text>
                  )}
                </>
              )}

              {/* Sleep time — no reminders inside this window */}
              <View style={styles.quietHeader}>
                <Text style={[styles.reminderSub, { color: colors.onSurfaceTertiary }]}>Sleep time</Text>
                <Switch
                  testID="settings-quiet-switch"
                  value={settings.quiet_hours_enabled}
                  onValueChange={toggleQuiet}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              </View>
              {settings.quiet_hours_enabled && (
                <View style={styles.intervalRow}>
                  <Pressable
                    testID="settings-quiet-start"
                    onPress={() => {
                      setQuietValue(String(Math.floor(settings.quiet_start_minutes / 60)));
                      setQuietEdit("start");
                    }}
                    style={[styles.intervalPill, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}
                  >
                    <Text style={[styles.intervalText, { color: colors.onSurfaceTertiary }]}>
                      From {fmtClock(settings.quiet_start_minutes)}
                    </Text>
                  </Pressable>
                  <Pressable
                    testID="settings-quiet-end"
                    onPress={() => {
                      setQuietValue(String(Math.floor(settings.quiet_end_minutes / 60)));
                      setQuietEdit("end");
                    }}
                    style={[styles.intervalPill, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}
                  >
                    <Text style={[styles.intervalText, { color: colors.onSurfaceTertiary }]}>
                      To {fmtClock(settings.quiet_end_minutes)}
                    </Text>
                  </Pressable>
                </View>
              )}

              <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary }]}>
                Reminders keep coming on schedule even if you skip some. Logging anywhere restarts the
                countdown from that moment. Hold the notification to reveal the log buttons. Logging anywhere — in the app, on the
                widget, from the notification — clears whatever is still showing. Delivered on the
                installed app, not the web preview.
              </Text>
            </View>
          )}
        </Section>

        <Section title="Research">
          <Row
            icon="analytics-outline"
            label="Contribute to breath research"
            testID="settings-research-row"
            right={
              settings ? (
                <Switch
                  testID="settings-research-switch"
                  value={settings.research_consent}
                  onValueChange={toggleResearchConsent}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              ) : (
                <ActivityIndicator size="small" color={colors.brand} />
              )
            }
          />
          <Text style={[styles.reminderHint, { color: colors.onSurfaceTertiary, paddingBottom: spacing.lg }]}>
            Optional, off by default, and only used if you have an account. When on, these
            fields of your logs may be included in a research dataset under a pseudonymous
            ID: nostril side, blend, how open each side was, mood, energy and focus scores,
            date, hour, timezone offset and time recorded. Your email, name, account ID,
            notes and tags are never included. Turn it off any time: later exports leave you
            out, but copies a researcher already downloaded cannot be recalled.
          </Text>
        </Section>

        <Section title="Data">
          <Row
            icon="download-outline"
            label="Export data"
            testID="settings-export-row"
            onPress={exportData}
            right={
              exporting ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />
              )
            }
          />
          <View style={[styles.divider, { backgroundColor: colors.divider }]} />
          <Row
            icon="shield-checkmark-outline"
            label="Privacy policy"
            testID="settings-privacy-row"
            onPress={() => router.push("/privacy")}
            right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
          />
        </Section>

        {ACCOUNTS_ENABLED && user && (
          <Section title="Session">
            <Row
              icon="log-out-outline"
              label="Sign out"
              testID="settings-signout-row"
              onPress={() => signOut()}
              right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
            />
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <Row
              icon="phone-portrait-outline"
              label="Sign out everywhere"
              testID="settings-signout-all-row"
              onPress={signOutAll}
              right={<Ionicons name="chevron-forward" size={16} color={colors.onSurfaceTertiary} />}
            />
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <Row
              icon="trash-outline"
              label="Delete account"
              testID="settings-delete-account-row"
              onPress={() => setDeleteOpen(true)}
              danger
            />
          </Section>
        )}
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
  choices: { flexDirection: "row", gap: 8, marginTop: spacing.sm },
  choice: { flex: 1, alignItems: "center", gap: 8, borderRadius: 16 },
  choiceTitle: { flex: 0, marginTop: spacing.lg },
  root: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: spacing.lg },
  title: { fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.5 },
  scroll: { paddingHorizontal: 16, paddingBottom: spacing.xxl },
  section: { marginBottom: spacing.lg },
  sectionTitle: {
    fontFamily: fonts.medium,
    fontSize: 13,
    marginLeft: spacing.xs,
    marginBottom: spacing.sm,
  },
  sectionCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    gap: spacing.md,
  },
  rowIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.sm + 2,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: { fontFamily: fonts.medium, fontSize: 15, flex: 1 },
  rowRight: { alignItems: "flex-end" },
  providerText: { fontFamily: fonts.regular, fontSize: 13 },
  divider: { height: 1, marginLeft: 40 },
  intervalWrap: { paddingBottom: spacing.lg },
  intervalRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  reminderSub: {
    fontFamily: fonts.medium,
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  quietHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.md,
  },
  intervalPill: {
    paddingHorizontal: spacing.lg,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  intervalText: { fontFamily: fonts.medium, fontSize: 13 },
  reminderHint: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    marginTop: spacing.md,
  },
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
