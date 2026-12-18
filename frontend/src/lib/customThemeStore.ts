// Storage and live subscription for the Custom theme. Kept apart from
// customTheme.ts so that file stays pure (and testable in plain Node).
import { useSyncExternalStore } from "react";

import { CustomTheme, DEFAULT_CUSTOM, sanitizeCustom } from "@/src/lib/customTheme";
import { storage } from "@/src/utils/storage";

const KEY = "avirlog_custom_theme";
let current: CustomTheme = DEFAULT_CUSTOM;
const listeners = new Set<() => void>();

const loaded = storage
  .getItem<string>(KEY, "")
  .then((raw) => {
    // One JSON string: the storage helper types plain values only.
    current = sanitizeCustom(raw ? JSON.parse(raw) : {});
    listeners.forEach((l) => l());
  })
  .catch(() => {});

export async function getCustomTheme(): Promise<CustomTheme> {
  await loaded;
  return current;
}

export async function setCustomTheme(patch: Partial<CustomTheme>): Promise<CustomTheme> {
  await loaded;
  current = sanitizeCustom({ ...current, ...patch });
  listeners.forEach((l) => l());
  await storage.setItem(KEY, JSON.stringify(current));
  return current;
}

export function resetCustomTheme(): Promise<CustomTheme> {
  return setCustomTheme(DEFAULT_CUSTOM);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useCustomTheme(): CustomTheme {
  return useSyncExternalStore(subscribe, () => current, () => DEFAULT_CUSTOM);
}
