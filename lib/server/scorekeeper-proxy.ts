import "server-only";
import { z } from "zod";
import { proxyApi } from "./api-proxy";

const unavailable = "The scorekeeper service is temporarily unavailable.";
const createBody = z.strictObject({
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  email: z.string().optional(),
  initialPassword: z.string().optional(),
});

export async function proxyCreateScorekeeper(request: Request) {
  const parsed = createBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        code: "INVALID_INPUT",
        message: "Enter valid scorekeeper account details.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const headers = new Headers(request.headers);
  headers.set("Content-Type", "application/json");
  const upstreamRequest = new Request(request.url, {
    method: "POST",
    headers,
    body: JSON.stringify({ ...parsed.data, accountRole: "SCOREKEEPER" }),
  });
  return proxyApi(upstreamRequest, "/users", unavailable);
}

export function proxyScorekeepers(
  request: Request,
  target?: { id: string; password?: boolean },
) {
  if (target && !/^[1-9]\d{0,17}$/.test(target.id)) {
    return Response.json(
      {
        code: "INVALID_ID",
        message: "The scorekeeper identifier is not valid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  return proxyApi(
    request,
    target
      ? `/users/${target.id}${target.password ? "/password" : ""}`
      : "/users?role=scorekeeper",
    unavailable,
  );
}
