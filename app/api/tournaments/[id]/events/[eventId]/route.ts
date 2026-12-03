import { proxyEvents } from "@/lib/server/event-proxy";

async function event(
  request: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  const { id, eventId } = await params;
  return proxyEvents(request, id, { eventId });
}

export { event as DELETE, event as GET, event as PATCH };

