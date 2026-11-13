import { proxyAuth } from "@/lib/server/api-proxy";

export function POST(request: Request) {
  return proxyAuth(request, "/auth/logout");
}
