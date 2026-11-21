import { proxyTournamentById } from "@/lib/server/api-proxy";

async function events(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyTournamentById(request, id, { collection: "events" });
}

export { events as GET, events as POST };
