import "server-only";

export type AuthPath =
  "/auth/csrf" | "/auth/login" | "/auth/me" | "/auth/logout";
/** The tournament routes the UI may call. A tournament id is checked before it reaches this type. */
export type TournamentPath = "/tournaments" | `/tournaments/${string}`;
export type UserPath =
  "/users" | "/users?role=scorekeeper" | `/users/${string}`;
export type ApiPath = AuthPath | TournamentPath | UserPath;

interface ApiRequest {
  headers: Pick<Headers, "get">;
  method?: string;
  body?: string;
}

/** Send an API request without caching or following redirects; time out after 10 seconds. */
export function fetchApi(
  path: ApiPath,
  { headers, method = "GET", body }: ApiRequest,
): Promise<Response> {
  return fetch(apiUrl(path), {
    method,
    headers: upstreamHeaders(headers),
    body,
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
}

/** Build an endpoint URL, rejecting base URLs that contain more than an HTTP(S) origin. */
function apiUrl(path: ApiPath): URL {
  const base = new URL(process.env.API_BASE_URL || "http://localhost:8080");
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  ) {
    throw new Error(
      "API_BASE_URL must be an HTTP(S) origin without credentials or a path.",
    );
  }
  return new URL(path, base);
}

/** Extract the configured session cookie as a name=value pair, or return an empty string. */
export function getSessionCookie(rawCookie: string | null): string {
  const name = process.env.SESSION_COOKIE_NAME || "SESSION";
  return (
    rawCookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`)) || ""
  );
}

/** Forward the session cookie and allowed request headers to the backend API. */
function upstreamHeaders(incoming: Pick<Headers, "get">): Headers {
  const headers = new Headers({ Accept: "application/json" });
  const cookie = getSessionCookie(incoming.get("cookie"));
  if (cookie) headers.set("cookie", cookie);

  // Forward only these headers; never copy Host, Authorization, or forwarding headers.
  for (const name of ["content-type", "x-csrf-token"]) {
    const value = incoming.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}
