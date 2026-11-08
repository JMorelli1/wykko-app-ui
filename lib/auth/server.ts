import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { fetchApi, getSessionCookie } from "@/lib/server/api";
import {
  currentAccountSchema,
  parseOrThrow,
  type CurrentAccount,
} from "./types";
import { AuthError } from "./errors";

export type SessionResult =
  | { status: "authenticated"; account: CurrentAccount }
  | { status: "anonymous" | "unavailable" | "forbidden" };

/** Check the request's session with the API and return its status and validated account. */
export const readSession = cache(async (): Promise<SessionResult> => {
  // Wait for a real user request before checking the session, excluding this work from prerendering.
  await connection();
  const incoming = await headers();
  // Skip the API call when the request has no session cookie.
  if (!getSessionCookie(incoming.get("cookie"))) {
    return { status: "anonymous" };
  }

  try {
    const response = await fetchApi("/auth/me", { headers: incoming });

    if (response.status === 401) return { status: "anonymous" };
    if (response.status === 403) return { status: "forbidden" };
    if (!response.ok) return { status: "unavailable" };

    const account = parseOrThrow({
      schema: currentAccountSchema,
      value: await response.json(),
      error: new AuthError("Unable to parse account object"),
    });

    return { status: "authenticated", account };
  } catch {
    // Network failures and invalid account responses both mean the session cannot be checked.
    return { status: "unavailable" };
  }
});

/** Only anonymous visitors should be redirected; other failures need recovery UI. */
export async function readProtectedSession() {
  const session = await readSession();
  if (session.status === "anonymous") redirect("/login");
  return session;
}
