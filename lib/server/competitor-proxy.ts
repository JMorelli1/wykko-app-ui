import "server-only";
import { readSession } from "@/lib/auth/server";
import { getSessionCookie } from "@/lib/server/api";

/** PROVISIONAL upstream REST paths; confirm these with the competitor API developer. */
function upstreamUrl(tournamentId: string, registrationId?: string) {
  // Accept numeric IDs and UUID-like IDs, not path separators or query strings.
  const valid = /^[a-zA-Z0-9_-]+$/;
  if (!valid.test(tournamentId) || (registrationId && !valid.test(registrationId))) return null;
  const base = new URL(process.env.API_BASE_URL || "http://localhost:8000");
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.pathname !== "/" || base.search || base.hash)
    throw new Error("API_BASE_URL must be an HTTP(S) origin");
  return new URL(`/tournaments/${encodeURIComponent(tournamentId)}/competitors${registrationId ? `/${encodeURIComponent(registrationId)}` : ""}`, base);
}

export async function proxyCompetitor(request: Request, tournamentId: string, registrationId?: string) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  const session = await readSession();
  if (session.status === "anonymous") return Response.json({ code: "UNAUTHENTICATED", message: "Please sign in." }, { status: 401, headers });
  if (session.status === "authenticated" && session.account.accountRole !== "admin")
    return Response.json({ code: "FORBIDDEN", message: "Administrator access is required." }, { status: 403, headers });
  if (session.status !== "authenticated") return Response.json({ code: "API_UNAVAILABLE", message: "Unable to verify your session." }, { status: 503, headers });
  try {
    const url = upstreamUrl(tournamentId, registrationId);
    if (!url) return Response.json({ code: "INVALID_ID", message: "Invalid tournament or registration identifier." }, { status: 400, headers });
    const forwarded = new Headers({ Accept: "application/json" });
    const cookie = getSessionCookie(request.headers.get("cookie"));
    if (cookie) forwarded.set("Cookie", cookie);
    for (const name of ["content-type", "x-csrf-token"]) {
      const value = request.headers.get(name);
      if (value) forwarded.set(name, value);
    }
    const upstream = await fetch(url, {
      method: request.method,
      headers: forwarded,
      body: ["POST", "PATCH", "PUT"].includes(request.method) ? await request.text() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    const contentType = upstream.headers.get("content-type");
    if (contentType) headers.set("Content-Type", contentType);
    const body = [204, 205, 304].includes(upstream.status) ? null : await upstream.arrayBuffer();
    return new Response(body, { status: upstream.status, headers });
  } catch {
    return Response.json({ code: "API_UNAVAILABLE", message: "The competitor service is unavailable." }, { status: 504, headers });
  }
}
