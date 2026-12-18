// Offline outbox: breath logs made while signed in but unable to reach the
// server. Stored per user id, separate from the guest store and from the
// migration records. Storage only; api.ts wires in the network flush.
import { appendEntry, OutboxLog, removeConfirmed } from "@/src/lib/outboxLogic";
import { storage } from "@/src/utils/storage";

const key = (userId: string) => `avirlog_outbox_v1_${userId}`;

let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function readOutbox(userId: string): Promise<OutboxLog[]> {
  const raw = await storage.getItem<string>(key(userId), "");
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? (v as OutboxLog[]) : [];
  } catch {
    return [];
  }
}

export function addToOutbox(userId: string, entry: OutboxLog): Promise<void> {
  return locked(async () => {
    await storage.setItem(key(userId), JSON.stringify(appendEntry(await readOutbox(userId), entry)));
  });
}

export function confirmOutbox(userId: string, ids: string[]): Promise<void> {
  return locked(async () => {
    const next = removeConfirmed(await readOutbox(userId), ids);
    if (next.length === 0) await storage.removeItem(key(userId));
    else await storage.setItem(key(userId), JSON.stringify(next));
  });
}

export async function clearOutbox(userId: string): Promise<void> {
  await locked(async () => {
    await storage.removeItem(key(userId));
  });
}
