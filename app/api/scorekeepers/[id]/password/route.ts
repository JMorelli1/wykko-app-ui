import { proxyScorekeepers } from "@/lib/server/scorekeeper-proxy";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return proxyScorekeepers(request, { ...(await params), password: true });
}
