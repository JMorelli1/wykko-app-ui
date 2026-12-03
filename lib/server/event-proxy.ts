import "server-only";
import { proxyApi } from "./api-proxy";

const validId = /^[1-9][0-9]{0,18}$/;

type EventResource =
  | {
      eventId: string;
      entries?: boolean;
      entryId?: string;
      availableRings?: boolean;
      eligibleCompetitors?: boolean;
      scores?: true | "calculate" | "post" | "unpost" | "published";
    }
  | { action: "assignToRing" | "assignScorekeeper" };

export async function proxyEvents(
  request: Request,
  tournamentId: string,
  resource?: EventResource,
) {
  const eventId =
    resource && "eventId" in resource ? resource.eventId : undefined;
  const entryId =
    resource && "entryId" in resource ? resource.entryId : undefined;
  if (
    !validId.test(tournamentId) ||
    (eventId !== undefined && !validId.test(eventId)) ||
    (entryId !== undefined && !validId.test(entryId))
  ) {
    return Response.json(
      {
        code: "INVALID_ID",
        message: "The tournament, event or entry identifier is invalid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  let suffix = "";
  if (resource) {
    suffix =
      "action" in resource
        ? `/${resource.action}`
        : `/${resource.eventId}${
            resource.eligibleCompetitors
              ? "/eligible-competitors"
              : resource.availableRings
                ? "/available-rings"
                : resource.entries
                  ? "/entries"
                  : resource.scores
                    ? "/scores"
                    : ""
          }${typeof resource.scores === "string" ? `/${resource.scores}` : ""}${entryId ? `/${entryId}` : ""}`;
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
