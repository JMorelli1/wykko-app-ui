import "server-only";
import { readSession } from "@/lib/auth/server";
import { proxyApi } from "./api-proxy";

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
  const [tournamentId, registrationId] = segments;
  const path = tournamentId
    ? (`/tournaments/${tournamentId}/competitors${registrationId ? `/${registrationId}` : ""}` as const)
    : "/tournaments";
  return proxyApi(request, path, "The API is unavailable.");
}
