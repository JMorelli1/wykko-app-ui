import { proxyTournamentById } from "@/lib/server/api-proxy";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyTournamentById(request, id, { action: "activate" });
}
