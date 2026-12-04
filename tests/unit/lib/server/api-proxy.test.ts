// @vitest-environment node
import { POST as activateTournament } from "@/app/api/tournaments/[id]/activate/route";
import { POST as calculateScores } from "@/app/api/tournaments/[id]/events/[eventId]/scores/calculate/route";
import { POST as postScores } from "@/app/api/tournaments/[id]/events/[eventId]/scores/post/route";
import { GET as publishedScores } from "@/app/api/tournaments/[id]/events/[eventId]/scores/published/route";
import { PUT as saveScore } from "@/app/api/tournaments/[id]/events/[eventId]/scores/route";
import { GET as exportResults } from "@/app/api/tournaments/[id]/results/export/route";
import { POST as unpostScores } from "@/app/api/tournaments/[id]/events/[eventId]/scores/unpost/route";
import { getSessionCookie } from "@/lib/server/api";
import { proxyAuth } from "@/lib/server/api-proxy";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));

beforeEach(() => {
  vi.stubEnv("API_BASE_URL", "http://localhost:8000");
  vi.stubEnv("SESSION_COOKIE_NAME", "SESSION");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("forwards cookies, body and CSRF while excluding untrusted forwarding headers", async () => {
  const cookies = [
    "SESSION=rotated; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800",
    "other=value; Expires=Wed, 21 Oct 2030 07:28:00 GMT; Path=/",
  ];
  const upstream = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  cookies.forEach((cookie) => upstream.append("Set-Cookie", cookie));
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response('{"ok":true}', { status: 200, headers: upstream }),
    );
  vi.stubGlobal("fetch", fetch);
  const result = await proxyAuth(
    new Request("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        cookie: "SESSION=before; unrelated=secret",
        "X-CSRF-TOKEN": "masked",
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Forwarded-Host": "attacker.example",
        Forwarded: "host=attacker.example",
        Authorization: "Bearer unrelated-token",
      },
      body: "email=A%40example.com&password=p%26w",
    }),
    "/auth/login",
  );
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/auth/login");
  expect(options.headers.get("cookie")).toBe("SESSION=before");
  expect(options.headers.get("X-CSRF-TOKEN")).toBe("masked");
  expect(options.headers.has("X-Forwarded-Host")).toBe(false);
  expect(options.headers.has("Forwarded")).toBe(false);
  expect(options.headers.has("Authorization")).toBe(false);
  expect(options.body).toBe("email=A%40example.com&password=p%26w");
  expect(options.cache).toBe("no-store");
  expect(options.redirect).toBe("manual");
  expect(result.headers.getSetCookie()).toEqual(cookies);
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(await result.json()).toEqual({ ok: true });
});

test("preserves logout deletion and 204 without a response body", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(null, {
        status: 204,
        headers: { "Set-Cookie": "SESSION=; Path=/; Max-Age=0" },
      }),
    ),
  );
  const result = await proxyAuth(
    new Request("http://localhost:3000/api/auth/logout", { method: "POST" }),
    "/auth/logout",
  );
  expect(result.status).toBe(204);
  expect(await result.text()).toBe("");
  expect(result.headers.getSetCookie()).toEqual([
    "SESSION=; Path=/; Max-Age=0",
  ]);
});

test("preserves API errors and never caches them", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "INVALID_CREDENTIALS", message: "Sign-in failed" },
          { status: 401 },
        ),
      ),
  );
  const result = await proxyAuth(
    new Request("http://localhost:3000/api/auth/login", { method: "POST" }),
    "/auth/login",
  );
  expect(result.status).toBe(401);
  expect(await result.json()).toMatchObject({ code: "INVALID_CREDENTIALS" });
  expect(result.headers.get("cache-control")).toBe("no-store");
});

test("returns a safe error without leaking upstream connection details", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("private host details")),
  );
  const result = await proxyAuth(
    new Request("http://localhost:3000/api/auth/me"),
    "/auth/me",
  );
  expect(result.status).toBe(504);
  expect(await result.text()).not.toContain("private host details");
});

test("supports the configured session cookie name", () => {
  vi.stubEnv("SESSION_COOKIE_NAME", "CUSTOM_SESSION");
  expect(
    getSessionCookie("SESSION=old; CUSTOM_SESSION=right; other=ignore"),
  ).toBe("CUSTOM_SESSION=right");
});

test.each(["TimeoutError", "AbortError"])(
  "returns an uncached gateway timeout for %s",
  async (name) => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValue(new DOMException("private upstream detail", name)),
    );
    const result = await proxyAuth(
      new Request("http://localhost:3000/api/auth/me"),
      "/auth/me",
    );
    expect(result.status).toBe(504);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toEqual({
      code: "API_UNAVAILABLE",
      message: "The sign-in service is temporarily unavailable.",
    });
  },
);

test.each([204, 205, 304])(
  "preserves bodyless HTTP %s responses",
  async (status) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status })),
    );
    const result = await proxyAuth(
      new Request("http://localhost:3000/api/auth/me"),
      "/auth/me",
    );
    expect(result.status).toBe(status);
    expect(result.body).toBeNull();
  },
);

test("forwards HEAD without reading or returning the upstream body", async () => {
  const upstream = new Response("not a HEAD response body");
  const fetch = vi.fn().mockResolvedValue(upstream);
  vi.stubGlobal("fetch", fetch);
  const result = await proxyAuth(
    new Request("http://localhost:3000/api/auth/me", { method: "HEAD" }),
    "/auth/me",
  );
  expect(fetch.mock.calls[0][1]).toMatchObject({
    method: "HEAD",
    body: undefined,
  });
  expect(result.status).toBe(200);
  expect(result.body).toBeNull();
  expect(upstream.bodyUsed).toBe(false);
});

test.each([
  "not a URL",
  "ftp://localhost",
  "https://user:password@api.example",
  "https://api.example/nested",
])(
  "rejects invalid API configuration %s before sending a request",
  async (origin) => {
    vi.stubEnv("API_BASE_URL", origin);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await proxyAuth(
      new Request("http://localhost:3000/api/auth/me"),
      "/auth/me",
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(result.status).toBe(504);
    expect(await result.json()).toEqual({
      code: "API_UNAVAILABLE",
      message: "The sign-in service is temporarily unavailable.",
    });
  },
);

test.each([
  { method: "POST", suffix: "/calculate", route: calculateScores, status: 200 },
  { method: "POST", suffix: "/post", route: postScores, status: 204 },
  { method: "POST", suffix: "/unpost", route: unpostScores, status: 204 },
  { method: "GET", suffix: "/published", route: publishedScores, status: 200 },
  { method: "PUT", suffix: "", route: saveScore, status: 200 },
])(
  "relays $method scores$suffix to the event API",
  async ({ method, suffix, route, status }) => {
    const body =
      method === "PUT"
        ? '{"entryId":1,"judgeChairNumber":1,"score":9}'
        : undefined;
    const upstream =
      status === 204
        ? new Response(null, { status })
        : Response.json({ eventId: 41 });
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(upstream);
    vi.stubGlobal("fetch", fetch);

    const path = `/tournaments/7/events/41/scores${suffix}`;
    const response = await route(
      new Request(`http://localhost:3000/api${path}`, {
        method,
        headers: { Cookie: "SESSION=test", "X-CSRF-TOKEN": "token" },
        body,
      }),
      { params: Promise.resolve({ id: "7", eventId: "41" }) },
    );

    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(fetch).toHaveBeenCalledWith(
      new URL(path, "http://localhost:8000"),
      expect.objectContaining({ method }),
    );
    const options = fetch.mock.calls[0][1];
    expect(new Headers(options?.headers).get("X-CSRF-TOKEN")).toBe("token");
    if (body) expect(options?.body).toBe(body);
  },
);

test("activates a tournament through its upstream action path", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ tournamentId: 7, status: "ACTIVE" }));
  vi.stubGlobal("fetch", fetch);
  const result = await activateTournament(
    new Request("http://localhost:3000/api/tournaments/7/activate", {
      method: "POST",
    }),
    { params: Promise.resolve({ id: "7" }) },
  );
  expect(result.status).toBe(200);
  expect(String(fetch.mock.calls[0][0])).toBe(
    "http://localhost:8000/tournaments/7/activate",
  );
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST" });
});

test("relays the results workbook with its bytes and download filename", async () => {
  const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const fetch = vi.fn().mockResolvedValue(
    new Response(bytes, {
      headers: {
        "content-type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition":
          "attachment; filename=\"Fall.xlsx\"; filename*=UTF-8''Fall.xlsx",
      },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const result = await exportResults(
    new Request("http://localhost:3000/api/tournaments/7/results/export"),
    { params: Promise.resolve({ id: "7" }) },
  );
  expect(String(fetch.mock.calls[0][0])).toBe(
    "http://localhost:8000/tournaments/7/results/export",
  );
  expect(result.headers.get("content-disposition")).toContain("Fall.xlsx");
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
});

test("rejects a malformed id before calling the export API", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const result = await exportResults(
    new Request("http://localhost:3000/api/tournaments/x/results/export"),
    { params: Promise.resolve({ id: "../users" }) },
  );
  expect(result.status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
