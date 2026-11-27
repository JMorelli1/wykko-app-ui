import { proxyApi } from "@/lib/server/api-proxy";

async function users(request: Request) {
  return proxyApi(
    request,
    "/users",
    "The user service is temporarily unavailable.",
  );
}

export { users as GET };
