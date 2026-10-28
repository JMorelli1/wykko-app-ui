import "server-only";
import { fetchApi, type AuthPath } from "./api";

/** Relay an auth request and its response cookies; return 504 if forwarding fails. */
export async function proxyAuth(
  request: Request,
  path: AuthPath,
): Promise<Response> {
  const headers = new Headers({ "Cache-Control": "no-store" });

  try {
    const upstream = await fetchApi(path, {
      method: request.method,
      headers: request.headers,
      body: request.method === "POST" ? await request.text() : undefined,
    });
    const contentType = upstream.headers.get("content-type");
    // HEAD requests and these status codes must return a response without a body.
    const hasNoBody =
      request.method === "HEAD" || [204, 205, 304].includes(upstream.status);
    const body = hasNoBody ? null : await upstream.arrayBuffer();

    if (contentType) {
      headers.set("content-type", contentType);
    }

    // Keep Set-Cookie values separate; Expires attributes can contain commas.
    for (const cookie of upstream.headers.getSetCookie()) {
      headers.append("Set-Cookie", cookie);
    }

    return new Response(body, { status: upstream.status, headers });
  } catch {
    return Response.json(
      {
        code: "API_UNAVAILABLE",
        message: "The sign-in service is temporarily unavailable.",
      },
      { status: 504, headers },
    );
  }
}
