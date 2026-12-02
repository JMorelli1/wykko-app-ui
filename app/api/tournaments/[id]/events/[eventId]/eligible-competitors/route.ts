import { proxyEvents } from "@/lib/server/event-proxy";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  const { id, eventId } = await params;
  return proxyEvents(request, id, { eventId, eligibleCompetitors: true });
}
