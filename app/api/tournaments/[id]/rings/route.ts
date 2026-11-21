import { proxyTournamentById } from "@/lib/server/api-proxy";

async function rings(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return proxyTournamentById(request, id, { collection: "rings" });
}

export { rings as GET, rings as POST };
