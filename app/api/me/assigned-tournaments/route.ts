import { proxyApi } from "@/lib/server/api-proxy";
export function GET(request: Request) {
  return proxyApi(
    request,
    "/me/assigned-tournaments",
    "Unable to load assigned tournaments.",
  );
}
