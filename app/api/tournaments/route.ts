import { proxyTournaments } from "@/lib/server/api-proxy";

export function GET(request: Request) {
  return proxyTournaments(request, "/tournaments");
}

export function POST(request: Request) {
  return proxyTournaments(request, "/tournaments");
}
