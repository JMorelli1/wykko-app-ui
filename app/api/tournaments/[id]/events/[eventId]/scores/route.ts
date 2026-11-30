import { proxyEvents } from "@/lib/server/event-proxy";

async function scores(
  request: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  const { id, eventId } = await params;
  return proxyEvents(request, id, { eventId, scores: true });
}

export { scores as GET, scores as PUT };
