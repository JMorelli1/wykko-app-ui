import { proxyEvents } from "@/lib/server/event-proxy";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyEvents(request, id, { action: "assignScorekeeper" });
}
