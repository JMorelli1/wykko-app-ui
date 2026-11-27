import "server-only";
import { proxyApi } from "./api-proxy";

const validId = /^[1-9][0-9]{0,18}$/;

type EventResource =
  | { eventId: string; entries?: boolean }
  | { action: "assignToRing" | "assignScorekeeper" };

export async function proxyEvents(
  request: Request,
  tournamentId: string,
  resource?: EventResource,
) {
  const eventId =
    resource && "eventId" in resource ? resource.eventId : undefined;
  if (
    !validId.test(tournamentId) ||
    (eventId !== undefined && !validId.test(eventId))
  ) {
    return Response.json(
      {
        code: "INVALID_ID",
        message: "The tournament or event identifier is invalid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  let suffix = "";
  if (resource) {
    suffix =
      "action" in resource
        ? `/${resource.action}`
        : `/${resource.eventId}${resource.entries ? "/entries" : ""}`;
  }
  const response = await proxyApi(
    request,
    `/tournaments/${tournamentId}/events${suffix}`,
    "The event service is temporarily unavailable.",
  );
  if (request.method === "DELETE" && response.status === 200) {
    response.headers.delete("Content-Type");
    return new Response(null, { status: 204, headers: response.headers });
  }
  return response;
}
