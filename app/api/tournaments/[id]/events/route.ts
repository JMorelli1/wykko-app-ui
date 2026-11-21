import { proxyEvents } from "@/lib/server/event-proxy";

async function events(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return proxyEvents(request, (await params).id);
}

export { events as GET, events as POST };
