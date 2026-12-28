// JS side of the widget bridge. Talks to the App Group store shared with the
// WidgetKit extension (see targets/widget + modules/app-group-storage). All
// calls are safe no-ops when the native module is absent (web, Android, or a
// build without the widget), so callers never need to guard by platform.
import { requireOptionalNativeModule } from "expo";

import { api, daysAgoStr, onLogsChanged, todayStr } from "@/src/lib/api";
import { createBreathLog } from "@/src/lib/breathLog";
// Type-only: notifications.ts imports this module, so a value import would
// close a require cycle.
import type { ReminderConfig } from "@/src/lib/notifications";
import { clockLabel, localMoon, localSun } from "@/src/lib/place";
import { moonPhaseFraction, SkyTint, tintHex } from "@/src/lib/sky";
import type { ClothKind, Look, Skin } from "@/src/lib/skins";
import { SWARA } from "@/src/lib/swara";
import { NostrilState } from "@/src/theme/theme";

interface AppGroupNative {
  setNumber(key: string, value: number): void;
  getNumber(key: string): number;
  setString(key: string, value: string): void;
  getString(key: string): string | null;
  remove(key: string): void;
  reloadWidget(): void;
}

const M = requireOptionalNativeModule<AppGroupNative>("AppGroupStorage");

export const widgetAvailable = !!M;

// Tell the widget when to switch to its "LOG NOW" state, and remember the
// cadence so a widget tap can arm the next one itself.
export function setWidgetDue(nextDueEpochSeconds: number, intervalSeconds: number): void {
  if (!M) return;
  M.setNumber("intervalSeconds", intervalSeconds);
  M.setNumber("nextDueAt", nextDueEpochSeconds);
  M.reloadWidget();
}

// Mirror the reminder settings into the App Group, so a widget / Live Activity
// tap can re-book the reminder batch itself (the extension can't reach the
// app's own storage, and the app isn't running when the tap lands). Pass null
// when reminders are switched off. Read by SharedStore in
// targets/widget/index.swift.
export function setWidgetReminderConfig(cfg: ReminderConfig | null): void {
  if (!M) return;
  if (!cfg || !cfg.reminder_enabled) {
    M.setNumber("remindersEnabled", 0);
    return;
  }
  const style = cfg.reminder_style ?? "both";
  M.setNumber("remindersEnabled", 1);
  M.setNumber("intervalSeconds", cfg.reminder_interval_seconds);
  M.setNumber("quietEnabled", cfg.quiet_hours_enabled ? 1 : 0);
  M.setNumber("quietStart", cfg.quiet_start_minutes);
  M.setNumber("quietEnd", cfg.quiet_end_minutes);
  M.setNumber("reminderSound", cfg.reminder_sound === false ? 0 : 1);
  // Live-Activity-only mode books no notifications.
  M.setNumber("bookNotifications", style === "live" ? 0 : 1);
  // "Both" and "Live Activity" keep the countdown card up between reminders:
  // a log on the widget or the card rolls it over to the next one.
  M.setNumber("keepCard", style === "banner" ? 0 : 1);
  M.setNumber("advanced", cfg.advanced_logging ? 1 : 0);
}

// When the next reminder is due, in epoch ms, as the App Group has it — 0 when
// unknown. The widget extension rewrites this itself after a widget / Live
// Activity log, so it is fresher than anything the app's own storage holds.
export function getWidgetDue(): number {
  if (!M) return 0;
  try {
    return (M.getNumber("nextDueAt") || 0) * 1000;
  } catch {
    return 0;
  }
}

// Reminders turned off — calm the widget.
export function clearWidgetDue(): void {
  if (!M) return;
  M.setNumber("nextDueAt", 0);
  M.reloadWidget();
}

// Mirror the Advanced-logging setting to the widget + Live Activity so they show
// the preset-blend buttons when it's on, and the simple Left/Right/Both when off.
export function setWidgetAdvanced(advanced: boolean): void {
  if (!M) return;
  M.setNumber("advanced", advanced ? 1 : 0);
  M.reloadWidget();
}

// The skin in use, with every colour already worked out, as one JSON string:
// the widget only draws. Read by SkinLook in
// targets/_shared/SkinDrawing.swift.
// The valley's colours by day, and when a reminder is due (a sunset).
const VALLEY = { day: ["#5B7187", "#9FB2B8"], due: ["#C9733A", "#F2C27C"], far: "#6E818C", near: "#2F3541", rod: "#6A4527" };

export function setWidgetLook({ skin, cloth, look, tint, glass }: { skin: Skin; cloth: ClothKind; look: Look; tint: SkyTint; glass: boolean }): void {
  if (!M) return;
  const t = (hex: string) => tintHex(hex, tint);
  const next = JSON.stringify({
    skin: skin === "split" ? "split" : "flags",
    cloth,
    flags: look.flags,
    split: look.split,
    day: VALLEY.day.map(t),
    due: VALLEY.due.map(t),
    far: t(VALLEY.far),
    near: t(VALLEY.near),
    rod: t(VALLEY.rod),
    glass,
  });
  if (M.getString("look") === next) return;
  M.setString("look", next);
  M.reloadWidget();
}

// What the large widgets also show: sun and moon times, worked out here for the
// next two weeks because the widget cannot, and the suggestions that follow a
// log. Each follows its own switch in Settings.
const DAYS = 14;
export function setWidgetExtras(show: { moon: boolean; sun: boolean; tips: boolean }): void {
  if (!M) return;
  const days: Record<string, { sun?: string; moon?: string; phase?: number }> = {};
  const now = new Date();
  const time = (m: number | null) => (m === null ? "–" : clockLabel(m));
  for (let i = 0; i < DAYS && (show.moon || show.sun); i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
    const sun = localSun(d);
    const moon = localMoon(d);
    days[todayStr(d)] = {
      ...(show.sun && sun.city ? { sun: `↑${clockLabel(sun.sunriseMin)} ↓${clockLabel(sun.sunsetMin)}` } : {}),
      ...(show.moon ? { phase: moonPhaseFraction(d) } : {}),
      ...(show.moon && moon ? { moon: `↑${time(moon.riseMin)} ↓${time(moon.setMin)}` } : {}),
    };
  }
  const lines = (side: NostrilState) => SWARA[side].tips.map((t) => t.text);
  const tips = show.tips
    ? { left: lines("left"), both: lines("both"), right: lines("right") }
    : {};
  const next = { skyDays: JSON.stringify(days), tips: JSON.stringify(tips) };
  let changed = false;
  for (const [key, value] of Object.entries(next)) {
    if (M.getString(key) === value) continue;
    M.setString(key, value);
    changed = true;
  }
  if (changed) M.reloadWidget();
}

// How long before a reminder the countdown card appears, for logs made on the
// widget or the card itself, which book the next card natively.
export function setWidgetLiveLead(seconds: number): void {
  if (!M) return;
  M.setNumber("liveLead", seconds);
}

// Widget and Live Activity buttons can't fire a haptic directly — their App
// Intent runs in the extension process, where UIFeedbackGenerator is inert. The
// intent posts a brief local notification instead, whose alert sound carries
// the buzz. This mirrors the setting that turns that on and off.
export function setWidgetTapFeedback(enabled: boolean): void {
  if (!M) return;
  M.setNumber("tapFeedback", enabled ? 1 : 0);
  M.reloadWidget();
}

// Import logs made on the widget into the on-device store. Returns how many.
export async function importWidgetLogs(): Promise<number> {
  if (!M) return 0;
  const raw = M.getString("pendingLogs");
  if (!raw) return 0;
  M.remove("pendingLogs");
  let items: { state: NostrilState; at: number; blend?: number; id?: string }[] = [];
  try {
    items = JSON.parse(raw);
  } catch {
    return 0;
  }
  for (const it of items) {
    // `blend` (right-nostril %) is present on advanced preset-blend taps. The
    // log keeps the moment it was tapped (`at`), not the moment the app next
    // opened, and a stable id so an import that is repeated cannot duplicate it.
    if (!it?.state) continue;
    const id = it.id ?? (it.at ? `ext_${Math.round(it.at * 1000)}_${it.state}` : undefined);
    await createBreathLog(it.state, id, it.blend, it.at || undefined).catch(() => {});
  }
  await refreshWidgetSummary();
  return items.length;
}

// Mirror the last 7 days of logs into the App Group as "recentLogs"
// ([{state, at}], `at` in epoch seconds, oldest first), for the widget's
// "Last · Left · 9:41" line, today's counts and the large size's beads. The
// widget adds its own not-yet-imported taps (pendingLogs) on top.
let refreshing: Promise<void> | null = null;
let again = false;
export function refreshWidgetSummary(): Promise<void> {
  if (!M) return Promise.resolve();
  // Coalesce bursts (a day delete, an import of several taps): a change made
  // while a read is running gets one more read after it, never a lost update.
  if (refreshing) {
    again = true;
    return refreshing;
  }
  refreshing = (async () => {
    do {
      again = false;
      await writeSummary();
    } while (again);
    refreshing = null;
  })();
  return refreshing;
}

async function writeSummary(): Promise<void> {
  if (!M) return;
  try {
    const logs = await api<{ nostril_state: NostrilState; created_at: string }[]>(
      `/logs?start=${daysAgoStr(6)}&end=${todayStr()}`,
    );
    const recent = logs
      .map((l) => ({ state: l.nostril_state, at: Date.parse(l.created_at) / 1000 }))
      .filter((l) => Number.isFinite(l.at))
      .sort((a, b) => a.at - b.at)
      .slice(-1000);
    M.setString("recentLogs", JSON.stringify(recent));
    M.reloadWidget();
  } catch {
    // Offline or signed out mid-request: the widget keeps its last summary.
  }
}

onLogsChanged(() => {
  refreshWidgetSummary().catch(() => {});
});
