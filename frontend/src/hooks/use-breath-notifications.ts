// Bridges reminder notifications to the app. A tapped Left/Right/Both button
// logs the entry (and shows a confirmation in the notification bar); tapping
// the notification body opens the app on the Log screen. A log restarts the
// reminder cadence from that moment; opening the app only tops the booked
// batch up and reopens the Live Activity window if one is due.
// Native only.
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

import { useToast } from "@/src/components/Toast";
import { api } from "@/src/lib/api";
import { createBreathLog } from "@/src/lib/breathLog";
import {
  actionToBlend,
  actionToState,
  afterLog,
  clearBreathPrompts,
  keepsCard,
  configureNotifications,
  ensureLiveWindow,
  ensureReminderArmed,
  presentLogConfirmation,
  ReminderConfig,
  reminderStyle,
} from "@/src/lib/notifications";
import { importWidgetLogs, refreshWidgetSummary } from "@/src/lib/widgetBridge";
import { STATE_META } from "@/src/theme/theme";

// Notification responses already acted on in this process (see handle()).
const handledResponses = new Set<string>();

async function getReminderConfig(): Promise<ReminderConfig | null> {
  try {
    return await api<ReminderConfig>("/settings");
  } catch {
    return null;
  }
}

export function useBreathNotifications() {
  const { showToast } = useToast();

  useEffect(() => {
    if (Platform.OS === "web") return;

    configureNotifications().catch(() => {});

    const handle = async (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const actionId = response.actionIdentifier;
      // A tap that cold-starts the app arrives twice — through the listener
      // and through getLastNotificationResponseAsync() — and the stored last
      // response is never cleared by expo itself. Handle each response once,
      // or the user gets two "Logged" banners and the countdown restarts twice.
      const responseKey = `${response.notification.request.identifier}_${actionId}`;
      if (handledResponses.has(responseKey)) return;
      handledResponses.add(responseKey);
      Notifications.clearLastNotificationResponse();
      // Advanced preset-blend buttons carry a right-nostril %; the plain
      // buttons just carry a side.
      const blend = actionToBlend(actionId);
      const state = blend ? blend.state : actionToState(actionId);

      if (state) {
        // Quick-log button. Use the notification id + action as a stable
        // idempotency key: if iOS suspended a background write before it
        // flushed, this same response is replayed on next open and the store
        // upserts the same row — so the log is never lost or duplicated.
        const key = `notif_${response.notification.request.identifier}_${actionId}`;
        try {
          await createBreathLog(state, key, blend?.right);
          const cfg = await getReminderConfig();
          // Clear the delivered reminder and restart the cadence from this log
          // (the card is rolled over, not closed, when the style keeps one);
          // then post the confirmation on top (order matters — the clear would
          // otherwise take it down too).
          await afterLog(cfg).catch(() => {});
          await presentLogConfirmation(state, reminderStyle(cfg));
          showToast(`Logged · ${STATE_META[state].label}`);
        } catch {
          showToast("Could not log from reminder", "error");
        }
      } else if (actionId === Notifications.DEFAULT_ACTION_IDENTIFIER) {
        // The notification itself was tapped — land on the Log screen. Clearing
        // it here means the reminder is gone by the time you log in the app.
        await clearBreathPrompts({ keepCard: keepsCard(await getReminderConfig()) });
        router.navigate("/(tabs)/log");
      }
    };

    Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(handle);

    // On foreground: import any logs made on the widget, then re-arm the chain
    // (covers ignored/swiped reminders and app restarts).
    // One pass at a time. On launch this runs once directly and again from
    // the first "active" event; side by side, both saw no card and each
    // booked one.
    let passRunning = false;
    const onActive = async () => {
      if (passRunning) return;
      passRunning = true;
      try {
        await activePass();
      } finally {
        passRunning = false;
      }
    };
    const activePass = async () => {
      // A widget tap already answered the reminder — clear it rather than
      // leaving it on the Lock Screen for a log that has been made. This must
      // finish BEFORE the window check below: run side by side, the clear could
      // land after a fresh Live Activity window opened and close it again.
      const imported = await importWidgetLogs().catch(() => 0);
      const armed = await getReminderConfig().catch(() => null);
      // A widget log has already rolled the card over; leave it up.
      if (imported > 0) await clearBreathPrompts({ keepCard: keepsCard(armed) }).catch(() => {});
      // An import refreshes the widget's summary itself; otherwise do it here,
      // so the widget catches up with logs synced or made elsewhere.
      else refreshWidgetSummary().catch(() => {});
      await getReminderConfig().then(async (cfg) => {
        if (!cfg?.reminder_enabled) return;
        // In order: the batch must be booked before the Live Activity window
        // looks up when the next reminder is due.
        await ensureReminderArmed(cfg).catch(() => {});
        // ActivityKit refuses to start a Live Activity from the background, and
        // reminders re-book after notification quick-logs — which never
        // foreground the app. So the window is routinely missing by the time
        // you next open AvirLog; reopen it here.
        await ensureLiveWindow(cfg).catch(() => {});
      });
    };
    // Only when the app is really on screen. A log made on the widget or the
    // Live Activity starts this process in the BACKGROUND to run its intent,
    // and that intent already re-books the reminders and rolls the card over
    // natively. Running the foreground pass on top of that had two pieces
    // of code opening and closing the card against each other.
    if (AppState.currentState === "active") void onActive();
    const appSub = AppState.addEventListener("change", (s) => {
      if (s === "active") void onActive();
    });

    return () => {
      sub.remove();
      appSub.remove();
    };
  }, [showToast]);
}
