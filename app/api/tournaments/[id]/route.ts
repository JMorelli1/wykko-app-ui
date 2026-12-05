import { proxyTournamentById } from "@/lib/server/api-proxy";

async function tournament(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyTournamentById(request, id);
}

export { tournament as GET, tournament as PATCH };
