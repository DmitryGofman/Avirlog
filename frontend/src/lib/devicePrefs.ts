// Preferences that belong to this device rather than to the account: how the
// Living Banners scene is coloured, whether a suggestion follows a log, and
// how the Apple Watch reminder feels. Kept out of the /settings blob (as
// rollPref.ts is) so they need no backend field.
import { useSyncExternalStore } from "react";

import type { ClothKind } from "@/src/lib/skins";
import { storage } from "@/src/utils/storage";

/** True dark mode: never, whenever the phone is dark, or always. */
export type DarkMode = "off" | "phone" | "always";
export type WatchHaptic = "soft" | "medium" | "strong";

export interface DevicePrefs {
  dark_mode: DarkMode;
  // Glass bar, sheets and cards: Liquid Glass on iOS 26, a blur before it.
  liquid_glass: boolean;
  // Lean the Living Banners sky, rod and text toward the colour theme. Off
  // shows the scene in its original colours whatever the theme.
  banner_theme_tint: boolean;
  // After a log, show what tradition and research suggest for that state.
  suggest_activity: boolean;
  // The Apple Watch books its own reminders, so the wrist buzzes even while
  // the iPhone is in use.
  watch_reminders: boolean;
  watch_sound: boolean;
  watch_haptic: WatchHaptic;
  watch_buzzes: 1 | 2 | 3;
  // Insights: show the mood / energy / focus charts.
  insights_show_scores: boolean;
  // Insights: show the moon-phase and sun panel.
  lunar_panel: boolean;
  // Log screen: a small moon with its phase name, and sunrise / sunset times.
  home_moon: boolean;
  home_sun: boolean;
  // Flags skin: what the flags are made of.
  flag_cloth: ClothKind;
  // How many minutes before a reminder the Live Activity card appears.
  live_lead_minutes: 0 | 2 | 5 | 10;
}

export const DEFAULT_PREFS: DevicePrefs = {
  dark_mode: "off",
  liquid_glass: false,
  banner_theme_tint: true,
  suggest_activity: true,
  watch_reminders: true,
  watch_sound: false,
  watch_haptic: "medium",
  watch_buzzes: 1,
  insights_show_scores: false,
  lunar_panel: false,
  home_moon: true,
  home_sun: true,
  flag_cloth: "stitched",
  live_lead_minutes: 5,
};

const KEY = "avirlog_device_prefs";
let current: DevicePrefs = DEFAULT_PREFS;
const listeners = new Set<() => void>();

const loaded = storage
  .getItem<string>(KEY, "")
  .then((raw) => {
    // Stored as one JSON string: the storage helper types plain values only.
    const saved: Partial<DevicePrefs> = raw ? JSON.parse(raw) : {};
    current = { ...DEFAULT_PREFS, ...saved };
    listeners.forEach((l) => l());
  })
  .catch(() => {});

export async function getDevicePrefs(): Promise<DevicePrefs> {
  await loaded;
  return current;
}

export async function setDevicePrefs(patch: Partial<DevicePrefs>): Promise<DevicePrefs> {
  await loaded;
  current = { ...current, ...patch };
  listeners.forEach((l) => l());
  await storage.setItem(KEY, JSON.stringify(current));
  return current;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDevicePrefs(): DevicePrefs {
  return useSyncExternalStore(subscribe, () => current, () => DEFAULT_PREFS);
}
