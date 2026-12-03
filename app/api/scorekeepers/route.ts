import {
    proxyCreateScorekeeper,
    proxyScorekeepers,
} from "@/lib/server/scorekeeper-proxy";

export function GET(request: Request) {
  return proxyScorekeepers(request);
}

export function POST(request: Request) {
  return proxyCreateScorekeeper(request);
}
