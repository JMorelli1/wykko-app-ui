import { proxyCompetitor } from "@/lib/server/competitor-proxy";

type Context = 
{
  params: Promise<{
    tournamentId: string;
    registrationId: string;
  }>;
};

export async function GET(request: Request, { params }: Context) {
  const { tournamentId, registrationId } = await params;
  return proxyCompetitor(request, tournamentId, registrationId);
}
export async function PATCH(request: Request, { params }: Context) {
  const { tournamentId, registrationId } = await params;
  return proxyCompetitor(request, tournamentId, registrationId);
}
export async function DELETE(request: Request, { params }: Context) {
  const { tournamentId, registrationId } = await params;
  return proxyCompetitor(request, tournamentId, registrationId);
}
