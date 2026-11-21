import { createApiClient } from "@/lib/api/client";
import { currentAccountSchema } from "./types";

export function createAuthClient() {
  const api = createApiClient();

  return {
    refreshCsrf: api.refreshCsrf,
    resetCsrf: api.resetCsrf,
    me: () => api.request("/api/auth/me", currentAccountSchema),

    async login(email: string, password: string) {
      const account = await api.request(
        "/api/auth/login",
        currentAccountSchema,
        {
          method: "POST",
          form: new URLSearchParams({ email, password }),
        },
      );
      // Authentication succeeded even if the subsequent token request fails.
      const csrfReady = await api.refreshCsrf().then(
        () => true,
        () => false,
      );
      return { account, csrfReady };
    },

    async logout() {
      await api.empty("/api/auth/logout", { method: "POST" });
      api.resetCsrf();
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
