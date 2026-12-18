import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

import {
  api,
  apiReady,
  flushPendingLogs,
  getRefreshToken,
  hasApiToken,
  onAuthLost,
  setApiTokens,
  setApiUserId,
} from "@/src/lib/api";
import { clearLocalData } from "@/src/lib/localStore";
import { clearOutbox } from "@/src/lib/outbox";
import { forgetMigration, migrateLocalData, MigrationReport, resumeMigration } from "@/src/lib/migrate";
import { storage } from "@/src/utils/storage";

export interface User {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
  auth_provider: string;
  email_verified?: boolean;
  created_at?: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  // Resolve with a report of the on-device logs backed up to the account.
  signIn: (email: string, password: string) => Promise<MigrationReport | null>;
  signUp: (email: string, password: string) => Promise<MigrationReport | null>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (email: string, code: string, password: string) => Promise<void>;
  verifyEmail: (code: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  processSessionId: (sessionId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const USER_KEY = "avirlog_user";

function extractSessionId(url: string | null): string | null {
  if (!url) return null;
  const hashMatch = url.match(/#.*session_id=([^&]+)/);
  if (hashMatch) return decodeURIComponent(hashMatch[1]);
  const queryMatch = url.match(/[?&]session_id=([^&#]+)/);
  if (queryMatch) return decodeURIComponent(queryMatch[1]);
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // The cached profile lets the app stay "signed in" when it opens offline.
  const rememberUser = useCallback(async (u: User | null) => {
    setUser(u);
    if (u) await storage.setItem(USER_KEY, JSON.stringify(u));
    else await storage.removeItem(USER_KEY);
  }, []);

  const clearSession = useCallback(async () => {
    await setApiTokens(null);
    await rememberUser(null);
  }, [rememberUser]);

  // Back in the foreground while signed in: send any logs saved offline.
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") flushPendingLogs().catch(() => {});
    });
    return () => sub.remove();
  }, [signedIn]);

  // A refresh that fails for good signs the person out to local mode.
  useEffect(() => onAuthLost(() => setUser(null)), []);

  const processSessionId = useCallback(
    async (sessionId: string) => {
      const data = await api<{ session_token: string; user: User }>("/auth/session", {
        method: "POST",
        body: { session_id: sessionId },
      });
      await setApiTokens({ access_token: data.session_token, refresh_token: null });
      await setApiUserId(data.user.id);
      await rememberUser(data.user);
    },
    [rememberUser],
  );

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        // 1) Google redirect carrying session_id?
        if (Platform.OS === "web") {
          const sid =
            extractSessionId(window.location.hash) ?? extractSessionId(window.location.search);
          if (sid) {
            await processSessionId(sid);
            window.history.replaceState(null, "", window.location.pathname);
            return;
          }
        } else {
          const initialUrl = await Linking.getInitialURL();
          const sid = extractSessionId(initialUrl);
          if (sid) {
            await processSessionId(sid);
            return;
          }
        }
        // 2) Existing stored session (restored by api.ts at startup)
        await apiReady;
        if (hasApiToken()) {
          try {
            const me = await api<User>("/auth/me");
            if (!cancelled) await rememberUser(me);
            // Finish a backup that failed part-way last time.
            resumeMigration(me.id).catch(() => {});
            // Send logs saved while offline.
            flushPendingLogs().catch(() => {});
          } catch (e: any) {
            if (hasApiToken() && !(e?.status >= 400 && e?.status < 500)) {
              // Offline or server trouble: stay signed in with the cached profile.
              const cached = await storage.getItem<string>(USER_KEY, "");
              if (cached && !cancelled) setUser(JSON.parse(cached) as User);
            } else {
              await clearSession();
            }
          }
        }
      } catch {
        await clearSession();
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();

    // Hot deep-link fallback (mobile)
    let sub: { remove: () => void } | undefined;
    if (Platform.OS !== "web") {
      sub = Linking.addEventListener("url", (event) => {
        const sid = extractSessionId(event.url);
        if (sid) processSessionId(sid).catch(() => {});
      });
    }

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [processSessionId, rememberUser, clearSession]);

  // Store the new session, back up the on-device logs, then show the user.
  const completeAuth = async (data: TokenResponse, mode: "signup" | "signin") => {
    await setApiTokens({ access_token: data.access_token, refresh_token: data.refresh_token });
    await setApiUserId(data.user.id);
    let report: MigrationReport | null = null;
    try {
      report = await migrateLocalData(data.user.id, mode);
    } catch {
      report = null;
    }
    // Logs this user saved offline on an earlier session.
    flushPendingLogs().catch(() => {});
    await rememberUser(data.user);
    return report;
  };

  const signIn = async (email: string, password: string) => {
    const data = await api<TokenResponse>("/auth/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password },
    });
    return completeAuth(data, "signin");
  };

  const signUp = async (email: string, password: string) => {
    const data = await api<TokenResponse>("/auth/register", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password },
    });
    return completeAuth(data, "signup");
  };

  const signInWithGoogle = async () => {
    const redirectUrl =
      Platform.OS === "web" ? window.location.origin + "/" : Linking.createURL("auth");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

    if (Platform.OS === "web") {
      window.location.href = authUrl;
      return;
    }
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type === "success" && result.url) {
      const sid = extractSessionId(result.url);
      if (sid) await processSessionId(sid);
    }
  };

  const signOut = async () => {
    // One try to send offline logs; anything left stays for this user's next sign-in.
    await flushPendingLogs().catch(() => {});
    try {
      // Evaluated per attempt so a retry after a token refresh sends the new one.
      await api("/auth/logout", { method: "POST", body: () => ({ refresh_token: getRefreshToken() }) });
    } catch {
      // best-effort: the tokens are cleared on this device either way
    }
    await clearSession();
  };

  const signOutEverywhere = async () => {
    await flushPendingLogs().catch(() => {});
    await api("/auth/logout-all", { method: "POST" });
    await clearSession();
  };

  const forgotPassword = async (email: string) => {
    await api("/auth/forgot", { method: "POST", body: { email: email.trim().toLowerCase() } });
  };

  const resetPassword = async (email: string, code: string, password: string) => {
    await api("/auth/reset", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), code: code.trim(), password },
    });
  };

  const verifyEmail = async (code: string) => {
    const data = await api<{ user: User }>("/auth/verify", {
      method: "POST",
      body: { code: code.trim() },
    });
    await rememberUser(data.user);
  };

  const resendVerification = async () => {
    await api("/auth/verify/resend", { method: "POST" });
  };

  const changePassword = async (current: string, next: string) => {
    const data = await api<{ access_token: string; refresh_token: string }>("/auth/change-password", {
      method: "POST",
      body: { current_password: current, new_password: next },
    });
    // Other sessions are revoked; this device continues on the new pair.
    await setApiTokens({ access_token: data.access_token, refresh_token: data.refresh_token });
  };

  const deleteAccount = async () => {
    const id = user?.id;
    await api("/auth/account", { method: "DELETE" });
    // The server has confirmed: the confirmation text promises everything is
    // removed, so wipe the on-device copy too.
    await clearLocalData();
    if (id) {
      await forgetMigration(id);
      await clearOutbox(id);
    }
    await clearSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signUp,
        signInWithGoogle,
        signOut,
        signOutEverywhere,
        forgotPassword,
        resetPassword,
        verifyEmail,
        resendVerification,
        changePassword,
        deleteAccount,
        processSessionId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
