import { proxyEvents } from "@/lib/server/event-proxy";

export async function POST(
  request: Request,
  {
    params,
  }: RouteContext<"/api/tournaments/[id]/events/[eventId]/scores/calculate">,
) {
  const { id, eventId } = await params;
  return proxyEvents(request, id, { eventId, scores: "calculate" });
}
