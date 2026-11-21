import "server-only";
import { proxyApi } from "./api-proxy";

const validId = /^[1-9][0-9]{0,18}$/;

export function proxyEvents(
  request: Request,
  tournamentId: string,
  eventId?: string,
) {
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
  const suffix = eventId === undefined ? "" : `/${eventId}`;
  return proxyApi(
    request,
    `/tournaments/${tournamentId}/events${suffix}`,
    "The event service is temporarily unavailable.",
  );
}
