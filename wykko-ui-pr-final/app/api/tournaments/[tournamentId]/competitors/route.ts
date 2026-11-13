import { proxyCompetitorApi } from "@/lib/server/competitor-proxy";
type Context = { params: Promise<{ tournamentId: string }> };
export async function GET(request: Request, { params }: Context) {
  return proxyCompetitorApi(request, [(await params).tournamentId]);
}
export async function POST(request: Request, { params }: Context) {
  return proxyCompetitorApi(request, [(await params).tournamentId]);
}
