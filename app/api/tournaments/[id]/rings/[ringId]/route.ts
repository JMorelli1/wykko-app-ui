import { proxyTournamentById } from "@/lib/server/api-proxy";

async function ring(
  request: Request,
  { params }: { params: Promise<{ id: string; ringId: string }> },
) {
  const { id, ringId } = await params;
  return proxyTournamentById(request, id, {
    collection: "rings",
    itemId: ringId,
  });
}

export { ring as DELETE, ring as PATCH };

