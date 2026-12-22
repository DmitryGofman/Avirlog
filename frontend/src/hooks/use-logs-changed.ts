import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { onLogsChanged } from "@/src/lib/api";

// Keeps an open screen true to the stored logs. A log made on the widget, the
// Live Activity, the watch or a notification is saved while a screen is already
// showing, so loading on focus alone leaves it behind the widget. Reloads once
// after a run of changes, and whenever the app comes back to the front.
// `onStale` runs at once, so an answer already on its way can be dropped.
export function useLogsChanged(reload: () => void, onStale?: () => void): void {
  const latest = useRef({ reload, onStale });
  useEffect(() => {
    latest.current = { reload, onStale };
  });
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const soon = () => {
        latest.current.onStale?.();
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => latest.current.reload(), 200);
      };
      const off = onLogsChanged(soon);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") soon();
      });
      return () => {
        if (timer) clearTimeout(timer);
        off();
        sub.remove();
      };
    }, []),
  );
}
