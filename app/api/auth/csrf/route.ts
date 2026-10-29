import { proxyAuth } from "@/lib/server/api-proxy";

export function GET(request: Request) {
  return proxyAuth(request, "/auth/csrf");
}
