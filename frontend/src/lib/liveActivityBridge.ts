// JS wrapper around the native LiveActivity module (modules/live-activity).
// Everything here is a safe no-op when the module isn't present — web, Expo Go,
// Android, or a build that hasn't compiled the target yet — so callers never
// need to guard platform themselves.
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

interface LiveActivityModule {
  isSupported(): boolean;
  isRunning(): boolean;
  startWindow(windowSeconds: number, leadSeconds: number): boolean;
  endAll(): void;
  status?(): string;
  showTest?(): string;
  endTest?(): void;
  lastError?(): string;
}

const LA = requireOptionalNativeModule<LiveActivityModule>("LiveActivity");

export function liveActivitySupported(): boolean {
  if (Platform.OS !== "ios" || !LA) return false;
  try {
    return LA.isSupported();
  } catch {
    return false;
  }
}

// Whether a logging window is open right now. False whenever the module is
// absent, so callers treat "can't tell" as "nothing running" and try to start.
export function liveActivityRunning(): boolean {
  if (Platform.OS !== "ios" || !LA) return false;
  try {
    return LA.isRunning();
  } catch {
    return false;
  }
}

// Book the next logging card (the countdown Live Activity + Dynamic Island).
// It counts down to a reminder `windowSeconds` away and appears `leadSeconds`
// before it; any card already up is closed. Returns whether one is now up or
// booked — false when ActivityKit refused, which it does for any attempt made
// while the app is in the background.
export function startBreathWindow(windowSeconds: number, leadSeconds: number): boolean {
  if (Platform.OS !== "ios" || !LA) return false;
  try {
    return LA.startWindow(windowSeconds, leadSeconds);
  } catch {
    // a missing/denied Live Activity should never break logging
    return false;
  }
}

// Close any open window (call right after a log).
export function endBreathWindow(): void {
  if (Platform.OS !== "ios" || !LA) return;
  try {
    LA.endAll();
  } catch {
    // ignore
  }
}

// What the card is doing right now, for the in-app reminder check.
export type CardStatus = "unsupported" | "off" | "none" | "waiting" | "counting" | "due";
export function liveActivityStatus(): CardStatus {
  if (Platform.OS !== "ios" || !LA?.status) return "unsupported";
  try {
    return LA.status() as CardStatus;
  } catch {
    return "unsupported";
  }
}

/** Put a test card on the Lock Screen now. "" when it is up, else the reason. */
export function showTestCard(): string {
  if (Platform.OS !== "ios" || !LA?.showTest) return "This build has no Live Activity card.";
  try {
    return LA.showTest();
  } catch (e) {
    return e instanceof Error ? e.message : "iOS did not say why.";
  }
}

export function endTestCard(): void {
  if (Platform.OS !== "ios") return;
  try {
    LA?.endTest?.();
  } catch {
    // it closes with the next log anyway
  }
}

/** Why iOS refused the last card, or "". */
export function cardError(): string {
  if (Platform.OS !== "ios") return "";
  try {
    return LA?.lastError?.() ?? "";
  } catch {
    return "";
  }
}
