// Pure decisions behind the local -> cloud migration. No React Native, no
// storage, no network: tested with plain Node (tests/migrateLogic.test.ts).

export const BULK_CHUNK_SIZE = 500;

export type MigrationMode = "signup" | "signin";

/** The shape of an on-device log, as much as the uploader needs. */
export interface LocalLogLike {
  id: string;
  nostril_state: string;
  blend?: number | null;
  left_open?: number | null;
  right_open?: number | null;
  mood_score?: number | null;
  energy_score?: number | null;
  focus_score?: number | null;
  note?: string | null;
  tags?: string[] | null;
  local_date: string;
  local_hour?: number | null;
  tz_offset_minutes?: number | null;
  created_at?: string | null;
}

export function chunk<T>(items: readonly T[], size: number = BULK_CHUNK_SIZE): T[][] {
  const n = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

/** Contract shape for /logs/bulk: optional fields are omitted when null. */
export function toBulkLog(l: LocalLogLike): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: l.id,
    nostril_state: l.nostril_state,
    tags: l.tags ?? [],
    local_date: l.local_date,
    local_hour: l.local_hour ?? 0,
  };
  const optional: (keyof LocalLogLike)[] = [
    "blend",
    "left_open",
    "right_open",
    "mood_score",
    "energy_score",
    "focus_score",
    "note",
    "tz_offset_minutes",
    "created_at",
  ];
  for (const k of optional) {
    const v = l[k];
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

/** Logs worth uploading: skips anything without an id or a date. */
export function uploadableLogs(logs: readonly LocalLogLike[]): LocalLogLike[] {
  return logs.filter((l) => !!l && typeof l.id === "string" && l.id && !!l.local_date && !!l.nostril_state);
}

/** On-device settings to PUT after sign-up. Timestamps are stamped by the server. */
export function signupSettingsPayload(local: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...local };
  delete out.research_consent_at;
  delete out.research_revoked_at;
  return out;
}

/**
 * After sign-in the server copy of the settings wins, except that a consent
 * the person gave on this device must not be silently lost.
 */
export function shouldPushConsent(localConsent: boolean, serverConsent: boolean): boolean {
  return localConsent === true && serverConsent === false;
}

export function migrationDoneKey(userId: string): string {
  return `avirlog_migrated_v1_${userId}`;
}

export function migrationModeKey(userId: string): string {
  return `avirlog_migrate_mode_${userId}`;
}

export interface MigrationReport {
  status: "done" | "partial" | "skipped";
  uploaded: number;
  total: number;
  message: string | null;
}

export function describeReport(
  status: MigrationReport["status"],
  uploaded: number,
  total: number,
): string | null {
  if (status === "skipped") return null;
  if (status === "partial") {
    return `Backed up ${uploaded} of ${total} logs so far. The rest will finish next time you open AvirLog.`;
  }
  if (total === 0) return null;
  return `Backed up ${total} ${total === 1 ? "log" : "logs"}`;
}
