import { proxyEvents } from "@/lib/server/event-proxy";

export async function DELETE(
  request: Request,
  {
    params,
  }: { params: Promise<{ id: string; eventId: string; entryId: string }> },
) {
  const { id, eventId, entryId } = await params;
  return proxyEvents(request, id, { eventId, entries: true, entryId });
}
