// Shared "create a breath log" used by the Log screen and the reminder
// notification action buttons. Routes through api(), so it works against the
// on-device store (guest) or the backend (signed in) automatically.
import { api, todayStr } from "./api";
import { BreathLog, NostrilState } from "@/src/theme/theme";

// `idempotencyKey` lets notification quick-logs pass a stable id so that a
// delivery which is retried (e.g. a background write iOS suspended before it
// flushed, then replayed via getLastNotificationResponseAsync on next open)
// upserts the same row instead of dropping or duplicating it.
export async function createBreathLog(
  state: NostrilState,
  idempotencyKey?: string,
  blend?: number,
  // Epoch seconds the log was really made, for logs that reach the app later
  // (widget, Live Activity, watch). Defaults to now.
  madeAtSeconds?: number,
): Promise<BreathLog> {
  const made = madeAtSeconds ? new Date(madeAtSeconds * 1000) : new Date();
  return api<BreathLog>("/logs", {
    method: "POST",
    body: {
      ...(idempotencyKey ? { id: idempotencyKey } : {}),
      nostril_state: state,
      // A blend (right-nostril %) comes from the advanced widget/Live Activity
      // preset buttons; simple Left/Right/Both taps leave it unset.
      ...(blend != null ? { blend } : {}),
      tags: [],
      local_date: todayStr(made),
      local_hour: made.getHours(),
      ...(madeAtSeconds ? { created_at: made.toISOString() } : {}),
      // Minutes east of UTC (JS reports west, hence the sign flip). local_date
      // alone can't be re-anchored to the solar day later, so capture it now.
      tz_offset_minutes: -made.getTimezoneOffset(),
    },
  });
}
