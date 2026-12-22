import { fallbackForStatus, parseErrorDetail } from "./apiErrors";
import { localApi } from "./localStore";
import { toBulkLog } from "./migrateLogic";
import { addToOutbox, confirmOutbox, readOutbox } from "./outbox";
import {
  buildOutboxEntry,
  chunkEntries,
  isRetryableStatus,
  mergeDates,
  mergeLogs,
  parseRange,
} from "./outboxLogic";
import { singleFlight } from "./singleFlight";
import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

const ACCESS_KEY = "avirlog_token";
const REFRESH_KEY = "avirlog_refresh_token";
const UID_KEY = "avirlog_uid";
const TIMEOUT_MS = 15000;

// Auth routes where a 401 means "wrong credentials / bad token", not
// "access token expired", so refreshing would be wrong.
const NO_REFRESH = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/forgot",
  "/auth/reset",
]);

export interface TokenPair {
  access_token: string;
  refresh_token: string | null;
}

export type ApiError = Error & { status: number };

let accessToken: string | null = null;
let refreshToken: string | null = null;
let userId: string | null = null;
// True while the signed-in user may have logs waiting in the outbox (cheap check).
let outboxPending = false;
let tokensTouched = false;
const authLostListeners = new Set<() => void>();

function makeError(message: string, status: number): ApiError {
  const err = new Error(message) as ApiError;
  err.status = status;
  return err;
}

// Restore stored tokens once at startup. api() awaits this, so a call that
// runs before AuthContext mounts (a notification quick-log, say) does not
// mistake a signed-in user for a guest and write to the local store.
export const apiReady: Promise<void> = (async () => {
  const [a, r, u] = await Promise.all([
    storage.secureGet<string | null>(ACCESS_KEY, null),
    storage.secureGet<string | null>(REFRESH_KEY, null),
    storage.secureGet<string | null>(UID_KEY, null),
  ]);
  // A sign-in that finished while we were reading wins over what was stored.
  if (!tokensTouched) {
    accessToken = a ?? null;
    refreshToken = r ?? null;
    userId = a ? (u ?? null) : null;
    if (userId) outboxPending = (await readOutbox(userId)).length > 0;
  }
})().catch(() => {});

export async function setApiTokens(pair: TokenPair | null): Promise<void> {
  tokensTouched = true;
  accessToken = pair?.access_token ?? null;
  refreshToken = pair?.refresh_token ?? null;
  if (accessToken) await storage.secureSet(ACCESS_KEY, accessToken);
  else await storage.secureRemove(ACCESS_KEY);
  if (refreshToken) await storage.secureSet(REFRESH_KEY, refreshToken);
  else await storage.secureRemove(REFRESH_KEY);
  if (!pair) await setApiUserId(null);
}

/** Who the stored tokens belong to; the offline outbox is namespaced by it. */
export async function setApiUserId(id: string | null): Promise<void> {
  tokensTouched = true;
  userId = id;
  if (id) {
    await storage.secureSet(UID_KEY, id);
    outboxPending = (await readOutbox(id)).length > 0;
  } else {
    await storage.secureRemove(UID_KEY);
    outboxPending = false;
  }
}

/**
 * Send pending offline logs through /logs/bulk (idempotent by id, 500 a call).
 * Entries leave the outbox only after the server confirms them. Concurrent
 * callers share one run. Throws if the server cannot be reached; the entries
 * simply stay for next time.
 */
export const flushPendingLogs = singleFlight(async (): Promise<void> => {
  await apiReady;
  const uid = userId;
  if (!uid || !accessToken || !BASE) return;
  const pending = await readOutbox(uid);
  for (const part of chunkEntries(pending)) {
    await api("/logs/bulk", { method: "POST", body: { logs: part.map(toBulkLog) } });
    await confirmOutbox(uid, part.map((l) => l.id));
  }
  outboxPending = (await readOutbox(uid)).length > 0;
});

export function hasApiToken(): boolean {
  return !!accessToken;
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

/** Called when a refresh fails for good and the tokens were cleared. */
export function onAuthLost(listener: () => void): () => void {
  authLostListeners.add(listener);
  return () => {
    authLostListeners.delete(listener);
  };
}

interface ApiOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  // A function is evaluated on every attempt, so a retry after a token refresh
  // can send the rotated refresh token (used by logout).
  body?: unknown;
}

async function rawFetch(path: string, options: ApiOptions, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const body = typeof options.body === "function" ? (options.body as () => unknown)() : options.body;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${BASE}/api${path}`, {
      method: options.method ?? "GET",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e: any) {
    if (e?.name === "AbortError") throw makeError("Network timeout", 0);
    throw makeError("Could not reach the server. Check your connection.", 0);
  } finally {
    clearTimeout(timer);
  }
}

// Exchange the refresh token for a new pair. Refresh tokens are single-use,
// so every caller shares one in-flight request. Resolves true on success,
// false when the server rejected the token (tokens cleared, listeners told).
// Network failures throw instead, so being offline never signs anyone out.
const refreshSession = singleFlight(async (): Promise<boolean> => {
  const rt = refreshToken;
  if (!rt) {
    await dropSession();
    return false;
  }
  const res = await rawFetch("/auth/refresh", { method: "POST", body: { refresh_token: rt } }, null);
  if (res.ok) {
    try {
      const j = await res.json();
      if (typeof j.access_token === "string" && typeof j.refresh_token === "string") {
        await setApiTokens({ access_token: j.access_token, refresh_token: j.refresh_token });
        return true;
      }
    } catch {
      // fall through to the failure path
    }
  }
  if (res.status >= 500 || res.status === 429) {
    throw makeError(fallbackForStatus(res.status), res.status);
  }
  await dropSession();
  return false;
});

async function dropSession() {
  await setApiTokens(null);
  authLostListeners.forEach((l) => {
    try {
      l();
    } catch {
      // listeners must not break the caller
    }
  });
}

async function toError(res: Response): Promise<ApiError> {
  let detail: unknown;
  try {
    const j = await res.json();
    detail = j?.detail;
  } catch {
    // keep default
  }
  return makeError(parseErrorDetail(detail, res.status), res.status);
}

// Called after any change to the logs (create, edit, delete), wherever it was
// made. The widget bridge listens, to keep the home-screen widget's "last log"
// and today's counts current. A listener, not an import, to avoid a cycle
// (widgetBridge → breathLog → api).
type LogsChangedListener = () => void;
const logsChangedListeners: LogsChangedListener[] = [];
export function onLogsChanged(listener: LogsChangedListener): () => void {
  logsChangedListeners.push(listener);
  return () => {
    const i = logsChangedListeners.indexOf(listener);
    if (i >= 0) logsChangedListeners.splice(i, 1);
  };
}

export async function api<T = any>(path: string, options: ApiOptions = {}): Promise<T> {
  const result = await request<T>(path, options);
  if ((options.method ?? "GET") !== "GET" && path.startsWith("/logs")) {
    for (const l of [...logsChangedListeners]) l();
  }
  return result;
}

async function request<T>(path: string, options: ApiOptions): Promise<T> {
  await apiReady;

  const isAuthPath = path.startsWith("/auth/");

  // No backend configured: auth routes cannot work; data routes stay local.
  if (!BASE) {
    if (isAuthPath) throw makeError("Accounts are not available in this build.", 0);
    return localApi<T>(path, options);
  }

  // Guest / local mode: with no signed-in user, data routes are served from
  // on-device storage. Auth routes always go to the backend (login needs it).
  if (!accessToken && !isAuthPath) {
    return localApi<T>(path, options);
  }

  const uid = accessToken ? userId : null;
  const base = path.split("?")[0];
  const method = options.method ?? "GET";

  // Signed in: a log that cannot reach the server is kept on the device.
  if (uid && base === "/logs" && method === "POST") {
    try {
      const r = await serverCall<T>(path, options);
      afterSuccess(path);
      return r;
    } catch (e: any) {
      if (!isRetryableStatus(e?.status)) throw e;
      const body = (options.body ?? {}) as Record<string, any>;
      const now = new Date();
      const entry = buildOutboxEntry(body, uid, now.toISOString(), newLogId, now.getHours());
      await addToOutbox(uid, entry);
      outboxPending = true;
      return entry as T;
    }
  }

  // Signed in: reads include pending logs so an offline log shows up at once.
  if (uid && method === "GET" && (base === "/logs" || base === "/logs/dates")) {
    const range = parseRange(path);
    let server: any = null;
    try {
      server = await serverCall<any>(path, options);
      afterSuccess(path);
    } catch (e: any) {
      if (!isRetryableStatus(e?.status)) throw e;
    }
    const box = await readOutbox(uid);
    if (base === "/logs") return mergeLogs<any>(server ?? [], box, range) as T;
    return mergeDates(server ?? [], box, range) as T;
  }

  const r = await serverCall<T>(path, options);
  afterSuccess(path);
  return r;
}

function newLogId(): string {
  const c: any = (globalThis as any).crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `local_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

// A server call just worked, so try to drain anything waiting in the outbox.
function afterSuccess(path: string) {
  if (outboxPending && path !== "/logs/bulk") flushPendingLogs().catch(() => {});
}

async function serverCall<T>(path: string, options: ApiOptions): Promise<T> {
  const sent = accessToken;
  let res = await rawFetch(path, options, sent);

  if (res.status === 401 && sent && !NO_REFRESH.has(path)) {
    // If another call already rotated the tokens, just retry with the new one.
    const refreshed = accessToken !== sent && !!accessToken ? true : await refreshSession();
    if (!refreshed) throw makeError("Your session expired. Please sign in again.", 401);
    res = await rawFetch(path, options, accessToken);
  }

  if (!res.ok) throw await toError(res);
  try {
    return (await res.json()) as T;
  } catch {
    return undefined as T;
  }
}

export function todayStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function daysAgoStr(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return todayStr(d);
}
