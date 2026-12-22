// Local reminder notifications with Left / Right / Both action buttons.
//
// Model: a rolling batch. The next REMINDER_BATCH reminders are booked up
// front, so a reminder you ignore never stops the ones after it. Every log —
// from the app, a notification button, the widget or the Live Activity —
// re-books the batch from that moment (afterLog here, rebookReminders in the
// extension), and opening the app tops it up without restarting the cadence.
// Reminders never fire inside the sleep window. Native only; every call is a
// no-op on web.
import * as Notifications from "expo-notifications";
import { syncWatch } from "@/src/lib/watchBridge";
import { Platform } from "react-native";

import {
  cardError,
  CardStatus,
  endBreathWindow,
  endTestCard,
  liveActivityRunning,
  liveActivityStatus,
  showTestCard,
  startBreathWindow,
} from "@/src/lib/liveActivityBridge";
import { storage } from "@/src/utils/storage";
import { pickMessage, SWARA } from "@/src/lib/swara";
import {
  clearWidgetDue,
  getWidgetDue,
  setWidgetDue,
  setWidgetLiveLead,
  setWidgetReminderConfig,
} from "@/src/lib/widgetBridge";
import { getDevicePrefs } from "@/src/lib/devicePrefs";
import { nextUpcoming, reminderSlots } from "@/src/lib/reminderSlots";
import { NostrilState, STATE_META } from "@/src/theme/theme";

// iOS lets a Live Activity stay active for up to 8 hours, which covers every
// reminder interval the app offers. This used to be 10 minutes, so on an
// hour-long interval the card counted down to a moment that meant nothing and
// then vanished for the remaining fifty — the window now runs to the actual
// reminder time.
const LIVE_WINDOW_SECONDS = 8 * 3600;

// With "both" and "live", a log closes the card and the next one is BOOKED: on
// iOS 26 the system starts it by itself a few minutes before the next reminder
// (Settings → Show the card), app open or not. Before iOS 26 a card cannot be
// started later, so there it opens at once and counts down the whole interval.

// When the armed reminder is due, in epoch ms. Kept because a Live Activity can
// only be started with the app in the foreground: when the background attempt
// fails, the next app open needs to know how much of the window is left.
// When the reminder cadence last restarted (epoch ms) — sent to the watch.
const CADENCE_FROM_KEY = "avirlog_cadence_from";
const DUE_AT_KEY = "avirlog_next_due_at";

export const BREATH_CATEGORY = "breath-log";
// Advanced variant: the reminder offers three preset-blend buttons instead of
// plain Left / Right / Both, matching the widget + Live Activity.
export const BREATH_BLEND_CATEGORY = "breath-blend";
const CHANNEL_ID = "reminders";

// How a due reminder announces itself.
//   "banner" — only the classic notification (sound + Notification Centre).
//   "live"   — only the Live Activity: a countdown card on the Lock Screen and
//              in the Dynamic Island. Silent: iOS never buzzes for a Live
//              Activity the app starts itself (that needs a push server).
//   "both"   — the default: the card counts down between reminders and the
//              notification buzzes when it is due.
export type ReminderStyle = "banner" | "live" | "both";

export const REMINDER_STYLES: { value: ReminderStyle; label: string }[] = [
  { value: "both", label: "Both" },
  { value: "banner", label: "Notification" },
  { value: "live", label: "Live only" },
];

export interface ReminderConfig {
  reminder_enabled: boolean;
  reminder_interval_seconds: number;
  quiet_hours_enabled: boolean;
  quiet_start_minutes: number;
  quiet_end_minutes: number;
  // When on, the reminder shows preset-blend buttons (mirrors Advanced logging).
  advanced_logging?: boolean;
  // Absent on settings saved before this existed — treated as "both".
  reminder_style?: ReminderStyle;
  // When off, reminders arrive silently: the banner still appears, but there is
  // no alert tone and so no vibration either — on iOS a notification's haptic
  // is tied to its sound and can't be kept without it.
  reminder_sound?: boolean;
}

export function reminderStyle(cfg?: { reminder_style?: ReminderStyle } | null): ReminderStyle {
  return cfg?.reminder_style ?? "both";
}

const ACTION_TO_STATE: Record<string, NostrilState> = {
  "log-left": "left",
  "log-right": "right",
  "log-both": "both",
};

// Preset-blend actions → the right-nostril % they log and its dominant side.
// Seven levels, symmetric around even, matching the widget and Live Activity:
// 100 / 80 / 60 Ida · 50 even · 60 / 80 / 100 Pingala. The number is the share
// of the DOMINANT side, so "60% left" stores right = 40.
const ACTION_TO_BLEND: Record<string, { state: NostrilState; right: number }> = {
  "blend-l100": { state: "left", right: 0 },
  "blend-l80": { state: "left", right: 20 },
  "blend-l60": { state: "left", right: 40 },
  "blend-even": { state: "both", right: 50 },
  "blend-r60": { state: "right", right: 60 },
  "blend-r80": { state: "right", right: 80 },
  "blend-r100": { state: "right", right: 100 },
};

export function actionToState(actionId: string): NostrilState | null {
  return ACTION_TO_STATE[actionId] ?? null;
}

export function actionToBlend(actionId: string): { state: NostrilState; right: number } | null {
  return ACTION_TO_BLEND[actionId] ?? null;
}

let configured = false;

// Register the foreground presentation behaviour, the Left/Right/Both action
// category, and (Android) a high-importance channel. Safe to call repeatedly.
export async function configureNotifications(): Promise<void> {
  if (Platform.OS === "web") return;

  if (!configured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        // Honoured per-notification by content.sound; this only allows it.
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    configured = true;
  }

  await Notifications.setNotificationCategoryAsync(BREATH_CATEGORY, [
    { identifier: "log-left", buttonTitle: "Left", options: { opensAppToForeground: false } },
    { identifier: "log-both", buttonTitle: "Both", options: { opensAppToForeground: false } },
    { identifier: "log-right", buttonTitle: "Right", options: { opensAppToForeground: false } },
  ]);

  await Notifications.setNotificationCategoryAsync(BREATH_BLEND_CATEGORY, [
    { identifier: "blend-l100", buttonTitle: "100% Left", options: { opensAppToForeground: false } },
    { identifier: "blend-l80", buttonTitle: "80% Left", options: { opensAppToForeground: false } },
    { identifier: "blend-l60", buttonTitle: "60% Left", options: { opensAppToForeground: false } },
    { identifier: "blend-even", buttonTitle: "Even 50 / 50", options: { opensAppToForeground: false } },
    { identifier: "blend-r60", buttonTitle: "60% Right", options: { opensAppToForeground: false } },
    { identifier: "blend-r80", buttonTitle: "80% Right", options: { opensAppToForeground: false } },
    { identifier: "blend-r100", buttonTitle: "100% Right", options: { opensAppToForeground: false } },
  ]);

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Breath reminders",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.status === "granted") return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted || next.status === "granted";
}

// How many upcoming reminders are booked at once. iOS keeps at most 64 pending
// local notifications per app; 48 leaves room for the immediate "Logged"
// confirmations and the widget's tap buzz. At an hour's interval that is two
// days of reminders; at the 30-second test interval, 24 minutes.
//
// Booking a batch is what makes reminders reliable. The old model armed ONE
// reminder and relied on you answering it to arm the next — so the first
// reminder you ignored ended the chain until you happened to open the app.
// Now ignoring reminders changes nothing: the rest are already booked. Any log
// (app, notification, widget, Live Activity) re-books the batch from that
// moment, so the cadence restarts from your latest check.
// Keep in sync with REMINDER_BATCH in targets/widget/_shared/SharedLogging.swift.
export const REMINDER_BATCH = 48;
// Top the batch up on app open once fewer than this many remain.
const REFILL_BELOW = REMINDER_BATCH / 2;

function reminderContent(cfg: ReminderConfig): Notifications.NotificationContentInput {
  const advanced = !!cfg.advanced_logging;
  return {
    title: "Breath check",
    body: advanced
      ? "How open is each nostril? Hold to log a blend"
      : "Which nostril is active? Hold to log · Left / Both / Right",
    categoryIdentifier: advanced ? BREATH_BLEND_CATEGORY : BREATH_CATEGORY,
    sound: cfg.reminder_sound !== false,
  };
}

// Slots are booked in small concurrent chunks, soonest first, so that if iOS
// suspends the app part-way through (a log made from a notification button runs
// this while the app is awake only briefly) the soonest reminders are already in
// place. Measured on the simulator: 48 reminders take about a second either way.
const BOOK_CHUNK = 8;

async function bookSlots(cfg: ReminderConfig, slots: number[]): Promise<void> {
  const content = reminderContent(cfg);
  for (let i = 0; i < slots.length; i += BOOK_CHUNK) {
    await Promise.all(
      slots.slice(i, i + BOOK_CHUNK).map((at) =>
        Notifications.scheduleNotificationAsync({
          // Stable per-slot id, so booking the same slot twice replaces it.
          identifier: `breath-${Math.round(at / 1000)}`,
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(at),
            channelId: Platform.OS === "android" ? CHANNEL_ID : undefined,
          },
        }),
      ),
    );
  }
}

function isReminder(r: Notifications.NotificationRequest): boolean {
  return r.identifier.startsWith("breath-");
}

// Fire time of a scheduled reminder, read back from its slot id.
function slotOf(r: Notifications.NotificationRequest): number {
  return Number(r.identifier.slice("breath-".length)) * 1000;
}

// Cancel whatever is booked and book a fresh batch starting one interval from
// now. Called after every log and every settings change. The widget is lit at
// the first slot (shared "due" time).
export function scheduleNextReminder(cfg: ReminderConfig): Promise<void> {
  return oneAtATime(() => bookFresh(cfg));
}

// Booking is "cancel everything, then add 48": two of these overlapping (a
// settings tap while a log is still re-booking, or two quick settings taps)
// could leave reminders from the older call mixed in with the newer ones, or
// cancel the newer ones part-way. Every booking pass waits for the one before.
let bookingQueue: Promise<void> = Promise.resolve();
function oneAtATime(work: () => Promise<void>): Promise<void> {
  const turn = bookingQueue.then(work);
  bookingQueue = turn.catch(() => {});
  return turn;
}

async function bookFresh(cfg: ReminderConfig, opts?: { keepCard?: boolean }): Promise<void> {
  if (Platform.OS === "web" || !cfg.reminder_enabled) return;
  await configureNotifications();
  const style = reminderStyle(cfg);
  await cancelReminders({ keepCard: opts?.keepCard });
  // Let the widget extension re-book the same way after a widget / Live
  // Activity log, when this JS isn't running.
  setWidgetReminderConfig(cfg);

  // Live-Activity-only mode books no notifications — only the next due time.
  const from = Date.now();
  const slots = reminderSlots(cfg, from, style === "live" ? 1 : REMINDER_BATCH);
  // The watch books the same slots itself, from the same starting moment.
  void syncWatch(cfg, from);
  void storage.setItem(CADENCE_FROM_KEY, from);
  if (style !== "live") {
    await bookSlots(cfg, slots);
    // Read back what iOS holds. If any are missing (iOS dropped them, or
    // something else cancelled while this ran), book the same slots again;
    // the ids are per slot, so this replaces, never doubles.
    const held = (await Notifications.getAllScheduledNotificationsAsync()).filter(isReminder).length;
    if (held < slots.length) await bookSlots(cfg, slots);
  }
  const dueAt = slots[0];
  const delay = Math.max(5, Math.round((dueAt - Date.now()) / 1000));
  // The widget lights up on the same schedule whichever style is chosen.
  setWidgetDue(dueAt / 1000, cfg.reminder_interval_seconds);
  await storage.setItem(DUE_AT_KEY, dueAt);
  // Open the interactive Live Activity logging window (no-op if unsupported).
  // It counts down to the reminder and offers the log buttons.
  //
  // This SILENTLY FAILS whenever the app isn't in the foreground — ActivityKit
  // refuses to start an activity from the background, and the most common
  // re-arm path is a notification quick-log, which never foregrounds the app.
  // ensureLiveWindow() below is the recovery.
  //
  // "both" and "live": book the card for the next reminder. It appears the
  // chosen number of minutes before it is due.
  const lead = await liveLeadSeconds();
  if (style !== "banner" && !opts?.keepCard) startBreathWindow(Math.min(delay, LIVE_WINDOW_SECONDS), lead);
}

// How long before a reminder the card appears (Settings → Show the card).
// Mirrored to the App Group, so a log on the widget or the card books the next
// one the same way.
async function liveLeadSeconds(): Promise<number> {
  const lead = (await getDevicePrefs()).live_lead_minutes * 60;
  setWidgetLiveLead(lead);
  return lead;
}

// When the next reminder is actually due, in epoch ms (0 = unknown).
//
// The stored due time is only what THIS code last booked. A log made on the
// widget or the Live Activity re-books the batch in the extension, where the
// app's storage is out of reach — so trusting the stored value made the card
// count down to a reminder that had already been replaced. The booked
// notifications are the truth; in Live-Activity-only mode, which books none,
// the App Group's due time is (the extension rewrites it on every log).
async function currentDueAt(cfg: ReminderConfig): Promise<number> {
  const now = Date.now();
  if (reminderStyle(cfg) === "live") {
    const stored = await storage.getItem<number>(DUE_AT_KEY, 0);
    return Math.max(stored || 0, getWidgetDue());
  }
  const pending = (await Notifications.getAllScheduledNotificationsAsync()).filter(isReminder);
  return nextUpcoming(pending.map(slotOf), now);
}

// Re-open the Live Activity window if reminders are on, the style wants one,
// and none is running — e.g. because scheduleNextReminder ran in the background
// and ActivityKit refused it. Safe to call on every foreground: it starts an
// activity only when there genuinely isn't one.
export async function ensureLiveWindow(cfg: ReminderConfig): Promise<void> {
  endTestCard(); // the app is open again, so a test card has been seen
  if (Platform.OS !== "ios" || !cfg.reminder_enabled) return;
  const style = reminderStyle(cfg);
  if (style === "banner") return;
  if (liveActivityRunning()) return;
  const dueAt = await currentDueAt(cfg);
  if (!dueAt) return;
  if (dueAt !== (await storage.getItem<number>(DUE_AT_KEY, 0))) {
    // The reminder this app armed came and went, or the extension re-booked:
    // bring the stored time and the widget back in line with what is booked.
    await storage.setItem(DUE_AT_KEY, dueAt);
    if (style !== "live") setWidgetDue(dueAt / 1000, cfg.reminder_interval_seconds);
  }
  const secondsLeft = Math.round((dueAt - Date.now()) / 1000);
  // A few seconds left: the reminder is about to fire anyway. (This was 30 s,
  // which at the 30-second test interval meant the card never came back.)
  if (secondsLeft < 10) return;
  startBreathWindow(Math.min(secondsLeft, LIVE_WINDOW_SECONDS), await liveLeadSeconds());
}

// Everything that follows a log, wherever it was made: take down the prompt
// that asked, card included, then restart the cadence from now. Re-booking
// books the next card to appear shortly before the next reminder.
export async function afterLog(cfg: ReminderConfig | null): Promise<void> {
  if (Platform.OS === "web") return;
  await clearBreathPrompts();
  if (cfg?.reminder_enabled) await scheduleNextReminder(cfg);
}

// On app open: make sure reminders are still booked, WITHOUT restarting the
// cadence (opening the app is not a log). Books a fresh batch only when
// nothing is left; tops the batch up from its last slot when it is running low.
export function ensureReminderArmed(cfg: ReminderConfig): Promise<void> {
  return oneAtATime(() => topUp(cfg));
}

async function topUp(cfg: ReminderConfig): Promise<void> {
  if (Platform.OS === "web" || !cfg.reminder_enabled) return;
  setWidgetReminderConfig(cfg);
  // The watch keeps the last cadence it was sent; repeat it on app open in
  // case the watch app was installed since.
  void storage.getItem<number>(CADENCE_FROM_KEY, 0).then((from) => syncWatch(cfg, from || Date.now()));

  if (reminderStyle(cfg) === "live") {
    // No notifications to count in this mode, so the stored due time is the
    // only record. Re-arm only once it has passed — re-arming every time the
    // app opened used to restart the countdown on each open.
    // A card that is up (waiting, counting or "Due now") is the reminder in
    // this mode; re-arming would close it. Leave it until it is answered.
    if (liveActivityRunning()) return;
    const dueAt = await currentDueAt(cfg);
    if (!dueAt || dueAt <= Date.now()) await bookFresh(cfg);
    return;
  }

  const pending = (await Notifications.getAllScheduledNotificationsAsync()).filter(isReminder);
  if (pending.length === 0) {
    // The batch ran out. Book a new one but keep a card that is still asking.
    await bookFresh(cfg, { keepCard: liveActivityRunning() });
    return;
  }
  if (pending.length < REFILL_BELOW) {
    await configureNotifications();
    const last = Math.max(...pending.map(slotOf));
    await bookSlots(cfg, reminderSlots(cfg, last, REMINDER_BATCH - pending.length));
  }
}

// A quiet confirmation after a log made from a reminder's buttons: it goes
// straight to the Lock Screen list / Notification Centre with no banner and no
// sound ("passive"). It used to drop down as a second banner right after the
// reminder you had just answered, which read as the reminder firing twice.
// Skipped in Live-Activity-only mode, where the bar is meant to stay quiet.
export async function presentLogConfirmation(
  state: NostrilState,
  style: ReminderStyle = "both",
): Promise<void> {
  if (Platform.OS === "web" || style === "live") return;
  const meta = STATE_META[state];
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Logged · ${meta.label} · ${SWARA[state].sanskrit}`,
      body: pickMessage(state),
      sound: false,
      interruptionLevel: "passive",
    },
    trigger: null, // immediate
  });
}

// Take down whatever is still asking you to log: the delivered reminder sitting
// in Notification Centre and the Live Activity / Dynamic Island window. Called
// after EVERY log, wherever it came from — before this, logging inside the app
// left the reminder you tapped still sitting on the Lock Screen.
//
// With `keepCard` the Live Activity is left alone: used when the app is only
// being opened, or a widget log has already booked the next card natively, so
// that clearing does not take a waiting card down with it.
export async function clearBreathPrompts(opts?: { keepCard?: boolean }): Promise<void> {
  if (Platform.OS === "web") return;
  if (!opts?.keepCard) endBreathWindow();
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // dismissal is cosmetic — never let it break a log
  }
}

// Note: cancels SCHEDULED reminders only. Delivered ones are left alone — this
// runs at the top of scheduleNextReminder, right after a quick-log posts its
// "Logged" confirmation, and dismissing here would take that down too.
export async function cancelReminders(opts?: { keepCard?: boolean }): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await storage.setItem(DUE_AT_KEY, 0);
  clearWidgetDue();
  if (!opts?.keepCard) endBreathWindow();
}

// Whether this reminder style keeps the countdown card up between reminders.
export function keepsCard(cfg?: { reminder_enabled?: boolean; reminder_style?: ReminderStyle } | null): boolean {
  return !!cfg?.reminder_enabled && reminderStyle(cfg) !== "banner";
}

// Reminders switched off: also tell the widget extension, so a widget tap
// doesn't book a fresh batch behind the user's back.
export async function disableReminders(): Promise<void> {
  if (Platform.OS === "web") return;
  setWidgetReminderConfig(null);
  void syncWatch(null);
  await cancelReminders();
}

// ---- Reminder check ----
// What this phone has actually booked, read back from iOS, so a reminder that
// does not arrive can be told apart from one that was never booked.
export interface ReminderCheck {
  // Notification permission as iOS reports it.
  permission: "allowed" | "quiet" | "denied" | "not asked";
  // Banners / sounds allowed in iOS Settings (null when iOS does not say).
  banners: boolean | null;
  sounds: boolean | null;
  booked: number;
  // Epoch ms of the soonest and the latest booked reminder (0 = none).
  nextAt: number;
  lastAt: number;
  card: CardStatus;
  // When a waiting card is due to appear, epoch ms (0 = unknown).
  cardAt: number;
  // Why iOS refused the last card, or "".
  cardError: string;
}

export async function reminderCheck(cfg: ReminderConfig): Promise<ReminderCheck> {
  const p = await Notifications.getPermissionsAsync();
  const ios = p.ios;
  const S = Notifications.IosAuthorizationStatus;
  const permission: ReminderCheck["permission"] =
    ios?.status === S.AUTHORIZED || (!ios && p.granted)
      ? "allowed"
      : ios?.status === S.PROVISIONAL || ios?.status === S.EPHEMERAL
        ? "quiet"
        : ios?.status === S.DENIED || (!ios && !p.canAskAgain)
          ? "denied"
          : "not asked";
  const pending = (await Notifications.getAllScheduledNotificationsAsync()).filter(isReminder);
  const times = pending.map(slotOf).filter((t) => t > 0);
  return {
    permission,
    banners: ios?.allowsAlert ?? null,
    sounds: ios?.allowsSound ?? null,
    booked: pending.length,
    nextAt: nextUpcoming(times, Date.now()),
    lastAt: times.length ? Math.max(...times) : 0,
    card: liveActivityStatus(),
    cardAt: await currentDueAt(cfg).then(async (due) => (due ? due - (await liveLeadSeconds()) * 1000 : 0)),
    cardError: cardError(),
  };
}

// "Send a test": what a reminder will really look like in the chosen style. It
// used to send a notification whatever the style, so with "Card" chosen it
// looked as if the card did not work. The card goes up at once (iOS only starts
// one while the app is open), the notification follows in five seconds; neither
// touches what is booked. Returns "" or the reason the card could not be shown.
export async function sendTestReminder(cfg: ReminderConfig): Promise<string> {
  if (Platform.OS === "web") return "";
  const style = reminderStyle(cfg);
  const problem = style === "banner" || Platform.OS !== "ios" ? "" : showTestCard();
  if (style === "live" && Platform.OS === "ios") return problem;
  await configureNotifications();
  await Notifications.scheduleNotificationAsync({
    identifier: "test-reminder",
    content: { ...reminderContent(cfg), title: "Breath check (test)" },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: Platform.OS === "android" ? CHANNEL_ID : undefined,
    },
  });
  return problem;
}
