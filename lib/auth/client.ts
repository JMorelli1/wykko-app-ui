import { AuthError } from "./errors";
import {
  authErrorResponseSchema,
  csrfTokenSchema,
  currentAccountSchema,
  parseOrThrow,
  type CsrfToken,
} from "./types";

/** Call a same-origin auth route, parse its JSON, and convert failures to AuthError. */
async function request(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new AuthError("CONNECTION_ERROR");
  }

  // A 204 response has no JSON body to parse.
  if (response.status === 204) return undefined;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseOrThrow({
      schema: authErrorResponseSchema,
      value: body,
      error: new AuthError("CONNECTION_ERROR", response.status),
    });
    throw new AuthError(err.code, response.status);
  }
  return body;
}

/** Validate account data before the UI uses it. */
function accountFrom(value: unknown) {
  return parseOrThrow({
    schema: currentAccountSchema,
    value,
    error: new AuthError("INVALID_RESPONSE"),
  });
}

/** Create auth methods with an in-memory CSRF token kept separately for each client instance. */
export function createAuthClient() {
  let csrf: CsrfToken | undefined;

  /** Discard the old CSRF token and store a validated replacement for future requests. */
  async function refreshCsrf() {
    csrf = undefined;
    csrf = parseOrThrow({
      schema: csrfTokenSchema,
      value: await request("csrf"),
      error: new AuthError("INVALID_RESPONSE"),
    });
    return csrf;
  }

  /** Submit login or logout with a CSRF token to protect against cross-site request forgery. */
  async function modify(path: "login" | "logout", body?: URLSearchParams) {
    const token = csrf ?? (await refreshCsrf());
    try {
      return await request(path, {
        method: "POST",
        headers: {
          [token.headerName]: token.token,
          ...(body
            ? { "Content-Type": "application/x-www-form-urlencoded" }
            : {}),
        },
        body,
      });
    } catch (error) {
      // Refresh a rejected token for the next attempt, then rethrow without repeating the action.
      if (error instanceof AuthError && error.code === "INVALID_CSRF") {
        try {
          await refreshCsrf();
        } catch {
          throw new AuthError("CSRF_REFRESH_FAILED");
        }
      }
      if (error instanceof AuthError && error.code === "UNAUTHENTICATED")
        csrf = undefined;
      throw error;
    }
  }

  return {
    refreshCsrf,
    /** Forget the cached token so the next modifying request fetches a fresh one. */
    resetCsrf() {
      csrf = undefined;
    },
    /** Fetch and validate the account associated with the current session. */
    async me() {
      return accountFrom(await request("me"));
    },
    /** Sign in and report whether a fresh CSRF token is ready for subsequent actions. */
    async login(email: string, password: string) {
      const account = accountFrom(
        await modify("login", new URLSearchParams({ email, password })),
      );
      csrf = undefined;
      // Authentication succeeded even if the subsequent token request fails.
      const csrfReady = await refreshCsrf().then(
        () => true,
        () => false,
      );
      return { account, csrfReady };
    },
    /** End the session, require an empty response, and discard the cached CSRF token. */
    async logout() {
      const result = await modify("logout");
      if (result !== undefined) throw new AuthError("INVALID_RESPONSE");
      csrf = undefined;
    },
  };
}

/** Notify other tabs of a session change when BroadcastChannel is supported. */
export function announceSessionChange() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel("wykko-session");
  channel.postMessage("changed");
  channel.close();
}
