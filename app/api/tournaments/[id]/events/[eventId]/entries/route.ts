import { proxyEvents } from "@/lib/server/event-proxy";

async function entries(
  request: Request,
  { params }: { params: Promise<{ id: string; eventId: string }> },
) {
  const { id, eventId } = await params;
  return proxyEvents(request, id, { eventId, entries: true });
}

export { entries as GET, entries as POST };
