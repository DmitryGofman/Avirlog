// Local -> cloud migration. After the first sign-up / sign-in on this device,
// copy the on-device logs (and, for a new account, settings) to the server.
// The on-device copy is never deleted. Uploads are idempotent by log id, so a
// failed run is simply retried on the next launch while signed in.
import { api } from "@/src/lib/api";
import { localApi } from "@/src/lib/localStore";
import {
  chunk,
  describeReport,
  LocalLogLike,
  migrationDoneKey,
  migrationModeKey,
  MigrationMode,
  MigrationReport,
  shouldPushConsent,
  signupSettingsPayload,
  toBulkLog,
  uploadableLogs,
} from "@/src/lib/migrateLogic";
import { storage } from "@/src/utils/storage";

export type { MigrationReport } from "@/src/lib/migrateLogic";

let running: Promise<MigrationReport> | null = null;

async function upload(userId: string, mode: MigrationMode): Promise<MigrationReport> {
  const logs = uploadableLogs(await localApi<LocalLogLike[]>("/logs"));
  const total = logs.length;
  let uploaded = 0;
  let failed = false;

  for (const part of chunk(logs)) {
    try {
      const res = await api<{ imported?: number; skipped?: number }>("/logs/bulk", {
        method: "POST",
        body: { logs: part.map(toBulkLog) },
      });
      // imported + skipped both mean "the server has these".
      uploaded += ((res?.imported ?? 0) + (res?.skipped ?? 0)) || part.length;
    } catch {
      failed = true;
      break;
    }
  }

  if (!failed) {
    try {
      const local = await localApi<Record<string, any>>("/settings");
      if (mode === "signup") {
        await api("/settings", { method: "PUT", body: signupSettingsPayload(local) });
      } else if (local.research_consent === true) {
        const server = await api<Record<string, any>>("/settings");
        if (shouldPushConsent(true, server?.research_consent === true)) {
          await api("/settings", { method: "PUT", body: { research_consent: true } });
        }
      }
    } catch {
      failed = true;
    }
  }

  if (failed) {
    return { status: "partial", uploaded, total, message: describeReport("partial", uploaded, total) };
  }
  await storage.setItem(migrationDoneKey(userId), true);
  await storage.removeItem(migrationModeKey(userId));
  return { status: "done", uploaded: total, total, message: describeReport("done", total, total) };
}

/**
 * Run the migration for this user unless it already completed. A pending
 * "signup" run keeps its mode on retry, so the settings still get pushed.
 */
export async function migrateLocalData(userId: string, mode: MigrationMode): Promise<MigrationReport> {
  if (await storage.getItem<boolean>(migrationDoneKey(userId), false)) {
    return { status: "skipped", uploaded: 0, total: 0, message: null };
  }
  if (running) return running;
  const pending = await storage.getItem<string>(migrationModeKey(userId), "");
  const effective: MigrationMode = pending === "signup" ? "signup" : mode;
  await storage.setItem(migrationModeKey(userId), effective);
  running = upload(userId, effective).finally(() => {
    running = null;
  });
  return running;
}

/** On launch while signed in: finish a migration that failed part-way. */
export async function resumeMigration(userId: string): Promise<MigrationReport | null> {
  const pending = await storage.getItem<string>(migrationModeKey(userId), "");
  if (!pending) return null;
  return migrateLocalData(userId, pending === "signup" ? "signup" : "signin");
}

export async function forgetMigration(userId: string): Promise<void> {
  await storage.removeItem(migrationDoneKey(userId));
  await storage.removeItem(migrationModeKey(userId));
}
