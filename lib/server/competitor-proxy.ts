import "server-only";
import { readSession } from "@/lib/auth/server";
import { getSessionCookie } from "@/lib/server/api";

export async function proxyCompetitorApi(
  request: Request,
  segments: (string | undefined)[],
) {
  const baseHeaders = new Headers({ "Cache-Control": "no-store" });
  const session = await readSession();
  if (session.status === "anonymous")
    return Response.json(
      { code: "UNAUTHENTICATED", message: "Please sign in." },
      { status: 401, headers: baseHeaders },
    );
  if (
    session.status === "authenticated" &&
    session.account.accountRole !== "admin"
  )
    return Response.json(
      { code: "FORBIDDEN", message: "Administrator access is required." },
      { status: 403, headers: baseHeaders },
    );
  if (session.status !== "authenticated")
    return Response.json(
      { code: "API_UNAVAILABLE", message: "Unable to verify your session." },
      { status: 503, headers: baseHeaders },
    );
  if (
    segments.some((part) => part !== undefined && !/^[1-9][0-9]*$/.test(part))
  )
    return Response.json(
      { code: "INVALID_ID", message: "Invalid tournament or registration ID." },
      { status: 400, headers: baseHeaders },
    );
  try {
    const origin = new URL(process.env.API_BASE_URL || "http://localhost:8080");
    if (
      !["http:", "https:"].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    )
      throw new Error("Invalid API_BASE_URL");
    const [tournamentId, registrationId] = segments;
    const path = tournamentId
      ? `/tournaments/${tournamentId}/competitors${registrationId ? `/${registrationId}` : ""}`
      : "/tournaments";
    const headers = new Headers({ Accept: "application/json" });
    const cookie = getSessionCookie(request.headers.get("cookie"));
    if (cookie) headers.set("cookie", cookie);
    for (const name of ["content-type", "x-csrf-token"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const upstream = await fetch(new URL(path, origin), {
      method: request.method,
      headers,
      redirect: "manual",
      cache: "no-store",
      body: ["POST", "PATCH"].includes(request.method)
        ? await request.text()
        : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (upstream.headers.get("content-type"))
      baseHeaders.set("Content-Type", upstream.headers.get("content-type")!);
    return new Response(
      [204, 205, 304].includes(upstream.status)
        ? null
        : await upstream.arrayBuffer(),
      { status: upstream.status, headers: baseHeaders },
    );
  } catch {
    return Response.json(
      { code: "API_UNAVAILABLE", message: "The API is unavailable." },
      { status: 504, headers: baseHeaders },
    );
  }
}
