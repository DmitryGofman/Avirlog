// JS side of the Apple Watch link (modules/watch-bridge). The watch books its
// own reminders — a notification mirrored from the iPhone only reaches the
// wrist while the phone is locked — so the phone tells it the cadence and how
// the reminder should feel. A safe no-op without the native module.
import { requireOptionalNativeModule } from "expo";

import { getDevicePrefs } from "@/src/lib/devicePrefs";
import type { ReminderConfig } from "@/src/lib/notifications";

interface WatchNative {
  isWatchAppInstalled(): boolean;
  setContext(context: Record<string, number | string>): void;
}

const M = requireOptionalNativeModule<WatchNative>("WatchBridge");
const HAPTIC = { soft: 0, medium: 1, strong: 2 } as const;

// What the watch was last told about the cadence, so a change to the watch
// preferences alone can be re-sent without restarting it.
// The lens colours of the theme in use, so the watch shows the same ones.
let theme: { left: string; both: string; right: string } | null = null;

export function setWatchTheme(next: { left: string; both: string; right: string }): void {
  if (theme && theme.left === next.left && theme.both === next.both && theme.right === next.right) return;
  theme = next;
  if (synced) {
    void resyncWatch();
    return;
  }
  // At launch the reminder cadence is sent first, when reminders are on, and
  // carries the colours with it. If nothing has been sent a few seconds in,
  // reminders are off: send the colours on their own.
  setTimeout(() => {
    if (!synced) void resyncWatch();
  }, 4000);
}

let synced = false;

let lastCadence: { cfg: ReminderConfig | null; fromMs: number } = { cfg: null, fromMs: 0 };

// `fromMs` is the moment the cadence was (re)started — the watch computes the
// same slots from it as the phone does, so both use the same notification ids.
export async function syncWatch(cfg: ReminderConfig | null, fromMs: number = Date.now()): Promise<void> {
  lastCadence = { cfg, fromMs };
  synced = true;
  if (!M) return;
  const prefs = await getDevicePrefs();
  const on = !!cfg?.reminder_enabled && prefs.watch_reminders;
  try {
    M.setContext({
      enabled: on ? 1 : 0,
      interval: cfg?.reminder_interval_seconds ?? 0,
      quietEnabled: cfg?.quiet_hours_enabled ? 1 : 0,
      quietStart: cfg?.quiet_start_minutes ?? 0,
      quietEnd: cfg?.quiet_end_minutes ?? 0,
      from: fromMs / 1000,
      sound: prefs.watch_sound ? 1 : 0,
      haptic: HAPTIC[prefs.watch_haptic] ?? 1,
      buzzes: prefs.watch_buzzes,
      ...(theme ? { themeLeft: theme.left, themeBoth: theme.both, themeRight: theme.right } : null),
    });
  } catch {
    // The watch link is best-effort; phone reminders do not depend on it.
  }
}

// Re-send after a watch preference changed, keeping the current cadence.
export function resyncWatch(): Promise<void> {
  return syncWatch(lastCadence.cfg, lastCadence.fromMs || Date.now());
}

export function watchAppInstalled(): boolean {
  try {
    return !!M?.isWatchAppInstalled();
  } catch {
    return false;
  }
}
