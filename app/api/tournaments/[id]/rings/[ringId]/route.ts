import { proxyTournamentById } from "@/lib/server/api-proxy";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; ringId: string }> },
) {
  const { id, ringId } = await params;
  return proxyTournamentById(request, id, {
    collection: "rings",
    itemId: ringId,
  });
}
