// JS side of the Apple Watch link (modules/watch-bridge). The watch books its
// own reminders — a notification mirrored from the iPhone only reaches the
// wrist while the phone is locked — so the phone tells it the cadence and how
// the reminder should feel. A safe no-op without the native module.
import { requireOptionalNativeModule } from "expo";

import { getDevicePrefs } from "@/src/lib/devicePrefs";
import type { ReminderConfig } from "@/src/lib/notifications";
import type { ClothKind, Look, Skin } from "@/src/lib/skins";

interface WatchNative {
  isWatchAppInstalled(): boolean;
  setContext(context: Record<string, number | string>): void;
}

const M = requireOptionalNativeModule<WatchNative>("WatchBridge");
const HAPTIC = { soft: 0, medium: 1, strong: 2 } as const;

// What the watch was last told about the cadence, so a change to the watch
// preferences alone can be re-sent without restarting it.
// The skin in use and its colours, so the watch wears the same one. The three
// plain colours are what an older watch app reads; `look` is the whole skin.
let theme: { themeLeft: string; themeBoth: string; themeRight: string; look: string } | null = null;

export function setWatchLook({ skin, cloth, look }: { skin: Skin; cloth: ClothKind; look: Look }): void {
  const split = skin === "split";
  const next = {
    themeLeft: split ? look.split.left : look.flags.left.top,
    themeBoth: split ? look.split.both : look.flags.both.top,
    themeRight: split ? look.split.right : look.flags.right.top,
    look: JSON.stringify({ skin: split ? "split" : "flags", cloth, flags: look.flags, split: look.split }),
  };
  if (theme && theme.look === next.look) return;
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
      ...theme,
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
