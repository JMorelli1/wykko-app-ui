import { proxyCompetitor } from "@/lib/server/competitor-proxy";

type Context = 
{
  params: Promise<{ tournamentId: string }>;
};

export async function GET(request: Request, { params }: Context) {
  const { tournamentId } = await params;
  return proxyCompetitor(request, tournamentId);
}
export async function POST(request: Request, { params }: Context) {
  const { tournamentId } = await params;
  return proxyCompetitor(request, tournamentId);
}
