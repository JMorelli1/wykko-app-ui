import "server-only";
import {
  fetchApi,
  type ApiPath,
  type AuthPath,
  type TournamentPath,
} from "./api";

/** Relay a request and its response cookies; return 504 if forwarding fails. */
export async function proxyApi(
  request: Request,
  path: ApiPath,
  unavailableMessage: string,
): Promise<Response> {
  const headers = new Headers({ "Cache-Control": "no-store" });

  try {
    const upstream = await fetchApi(path, {
      method: request.method,
      headers: request.headers,
      body: ["POST", "PATCH", "PUT"].includes(request.method)
        ? await request.text()
        : undefined,
    });
    const contentType = upstream.headers.get("content-type");
    // HEAD requests and these status codes must return a response without a body.
    const hasNoBody =
      request.method === "HEAD" || [204, 205, 304].includes(upstream.status);
    const body = hasNoBody ? null : await upstream.arrayBuffer();

    if (contentType) {
      headers.set("content-type", contentType);
    }
    // Keep the API's download filename for file responses such as the results export.
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) {
      headers.set("content-disposition", disposition);
    }

    // Keep Set-Cookie values separate; Expires attributes can contain commas.
    for (const cookie of upstream.headers.getSetCookie()) {
      headers.append("Set-Cookie", cookie);
    }

    return new Response(body, { status: upstream.status, headers });
  } catch {
    return Response.json(
      { code: "API_UNAVAILABLE", message: unavailableMessage },
      { status: 504, headers },
    );
  }
}

/** Relay an auth request and its response cookies; return 504 if forwarding fails. */
export function proxyAuth(request: Request, path: AuthPath): Promise<Response> {
  return proxyApi(
    request,
    path,
    "The sign-in service is temporarily unavailable.",
  );
}

/** Relay a tournament request; return 504 if the API cannot be reached. */
export function proxyTournaments(
  request: Request,
  path: TournamentPath,
): Promise<Response> {
  return proxyApi(
    request,
    path,
    "The tournament service is temporarily unavailable.",
  );
}

export function proxyTournamentById(
  request: Request,
  id: string,
  resource?:
    | { collection: "events" | "rings"; itemId?: string }
    | { action: "close" | "activate" | "results/export" },
): Promise<Response> | Response {
  // Only numeric IDs may form part of the upstream path.
  if (!/^\d{1,18}$/.test(id)) {
    return Response.json(
      {
        code: "INVALID_ID",
        message: "The tournament identifier is not valid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (resource && "action" in resource) {
    return proxyTournaments(request, `/tournaments/${id}/${resource.action}`);
  }
  const itemId = resource?.itemId;
  if (itemId !== undefined && !/^[1-9]\d{0,17}$/.test(itemId)) {
    return Response.json(
      { code: "INVALID_ID", message: "The ring identifier is not valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const suffix = resource ? `/${resource.collection}` : "";
  return proxyTournaments(
    request,
    `/tournaments/${id}${suffix}${itemId === undefined ? "" : `/${itemId}`}`,
  );
}
