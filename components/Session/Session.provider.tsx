"use client";

import { ApiError } from "@/lib/api/errors";
import { createQueryClient } from "@/lib/query/client";
import { QueryClientProvider } from "@tanstack/react-query";

import { announceSessionChange, createAuthClient } from "@/lib/auth/client";
import { authNotice, type AuthNotice } from "@/lib/auth/errors";
import { subscribeToSessionEvents } from "@/lib/auth/session-events";
import {
    Fragment,
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from "react";
import type {
    SessionContextValue,
    SessionProviderProps,
    SessionStatus,
} from "./Session.types";

const SessionContext = createContext<SessionContextValue | null>(null);
const MAX_TIMEOUT_MS = 2_147_483_647;

/** Keep the server-verified session current and share sign-out actions with descendants. */
export function SessionProvider({
  initialAccount,
  children,
}: SessionProviderProps) {
  // Keep one client so its in-memory CSRF token survives re-renders.
  const [client] = useState(createAuthClient);
  const [queryClient] = useState(createQueryClient);
  const identity = useRef(initialAccount.id);
  const [account, setAccount] = useState(initialAccount);
  const [status, setStatus] = useState<SessionStatus>("ready");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<AuthNotice>();

  // Refs update immediately, so overlapping async handlers see the latest values.
  const logoutInProgress = useRef(false);
  const latestRequestId = useRef(0);
  const isMounted = useRef(false);
  const invalidatePendingRequests = useCallback(() => {
    latestRequestId.current++;
  }, []);

  const revalidate = useCallback(async () => {
    if (logoutInProgress.current) return;
    const requestId = ++latestRequestId.current;
    try {
      const updatedAccount = await client.me();
      // Only the latest request may update a provider that is still mounted.
      if (!isMounted.current || requestId !== latestRequestId.current) return;
      if (identity.current !== updatedAccount.id) {
        queryClient.clear();
        identity.current = updatedAccount.id;
      }
      setAccount(updatedAccount);
      setStatus("ready");
    } catch (error) {
      if (!isMounted.current || requestId !== latestRequestId.current) return;
      if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
        client.resetCsrf();
        queryClient.clear();
        setStatus("checking");
        // A full navigation discards the previous session's router state.
        window.location.replace("/login?reason=expired");
      } else {
        setStatus(
          error instanceof ApiError && error.code === "FORBIDDEN"
            ? "forbidden"
            : "unavailable",
        );
      }
    }
  }, [client, queryClient]);

  const retry = useCallback(async () => {
    if (logoutInProgress.current) return;
    // Explicit retries hide protected content; background checks keep it visible until they fail.
    setStatus("checking");
    await revalidate();
  }, [revalidate]);

  useEffect(() => {
    isMounted.current = true;
    const unsubscribe = subscribeToSessionEvents({
      onFocus: () => void revalidate(),
      onVisible: () => void revalidate(),
      onRestore: () => void retry(),
      onSessionChange: () => {
        // Another tab may have replaced the session, making our cached token stale.
        client.resetCsrf();
        void retry();
      },
    });
    // The server supplied the account; a browser check also receives any updated session cookie.
    const initialCheck = window.setTimeout(() => void revalidate(), 0);
    return () => {
      isMounted.current = false;
      window.clearTimeout(initialCheck);
      invalidatePendingRequests();
      unsubscribe();
    };
  }, [client, revalidate, retry, invalidatePendingRequests]);

  useEffect(() => {
    // Ask the API to confirm expiry; the browser clock alone cannot end a session.
    // Keep the delay between one second and the browser's maximum timer duration.
    const timeout = window.setTimeout(
      () => void retry(),
      Math.min(
        MAX_TIMEOUT_MS,
        Math.max(1_000, Date.parse(account.expiresAt) - Date.now()),
      ),
    );
    return () => window.clearTimeout(timeout);
  }, [account.expiresAt, retry]);

  async function logout() {
    if (logoutInProgress.current) return;
    logoutInProgress.current = true;
    // Invalidate pending session checks so they cannot overwrite the sign-out result.
    const requestId = ++latestRequestId.current;
    setBusy(true);
    setNotice(undefined);
    let isRedirecting = false;
    try {
      await client.logout();
      queryClient.clear();
      announceSessionChange();
      if (!isMounted.current || requestId !== latestRequestId.current) return;
      setStatus("checking");
      isRedirecting = true;
      window.location.replace("/login?reason=signed-out");
    } catch (error) {
      if (!isMounted.current || requestId !== latestRequestId.current) return;
      if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
        queryClient.clear();
        setStatus("checking");
        isRedirecting = true;
        window.location.replace("/login?reason=expired");
      } else {
        // A rejected sign-out leaves the session intact and lets the user retry.
        setNotice(authNotice(error));
        setStatus("ready");
      }
    } finally {
      // Keep checks paused until navigation finishes so they cannot replace the redirect reason.
      if (!isRedirecting) {
        logoutInProgress.current = false;
        if (isMounted.current && requestId === latestRequestId.current) {
          setBusy(false);
        }
      }
    }
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionContext value={{ account, status, retry, busy, notice, logout }}>
        <Fragment key={account.id}>{children}</Fragment>
      </SessionContext>
    </QueryClientProvider>
  );
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) {
    throw new Error("useSession must be used within SessionProvider.");
  }
  return session;
}
