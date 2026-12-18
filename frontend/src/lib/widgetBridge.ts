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

// The widget and Live Activity take the colours of the app's paper (Settings →
// Color theme), and switch to Midnight in dark mode when the app does. Only a
// change reloads the widget, so calling this on launch is cheap.
export function setWidgetPaper(paper: string, midnightInDark: boolean): void {
  if (!M) return;
  const dark = midnightInDark ? 1 : 0;
  if (M.getString("paper") === paper && M.getNumber("paperDark") === dark) return;
  M.setString("paper", paper);
  M.setNumber("paperDark", dark);
  M.reloadWidget();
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
      .slice(-300);
    M.setString("recentLogs", JSON.stringify(recent));
    M.reloadWidget();
  } catch {
    // Offline or signed out mid-request: the widget keeps its last summary.
  }
}

onLogsChanged(() => {
  refreshWidgetSummary().catch(() => {});
});
