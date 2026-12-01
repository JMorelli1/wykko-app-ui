import { proxyEvents } from "@/lib/server/event-proxy";

export async function GET(
  request: Request,
  {
    params,
  }: RouteContext<"/api/tournaments/[id]/events/[eventId]/scores/published">,
) {
  const { id, eventId } = await params;
  return proxyEvents(request, id, { eventId, scores: "published" });
}
