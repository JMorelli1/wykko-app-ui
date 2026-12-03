import { proxyScorekeepers } from "@/lib/server/scorekeeper-proxy";

async function account(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return proxyScorekeepers(request, await params);
}

export { account as DELETE, account as GET, account as PATCH };

