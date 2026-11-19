// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { GET, POST } from "@/app/api/tournaments/route";
import { GET as getOne } from "@/app/api/tournaments/[id]/route";
import { PATCH as patchEvent, DELETE as deleteEvent } from "@/app/api/tournaments/[id]/events/[eventId]/route";

beforeEach(() => {
  vi.stubEnv("API_BASE_URL", "http://localhost:8000");
  vi.stubEnv("SESSION_COOKIE_NAME", "SESSION");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const forwardedHeaders = {
  cookie: "SESSION=abc; unrelated=secret",
  "X-CSRF-TOKEN": "masked",
  "Content-Type": "application/json",
  "X-Forwarded-Host": "attacker.example",
  Authorization: "Bearer unrelated-token",
};

test("lists tournaments through the session cookie and returns the API response uncached", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json([{ id: 1, name: "A", venue: "B", startTimestamp: "2026-09-12T15:00:00Z" }]));
  vi.stubGlobal("fetch", fetch);
  const result = await GET(new Request("http://localhost:3000/api/tournaments", { headers: forwardedHeaders }));
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments");
  expect(options.method).toBe("GET");
  expect(options.body).toBeUndefined();
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(options.headers.has("Authorization")).toBe(false);
  expect(options.headers.has("X-Forwarded-Host")).toBe(false);
  expect(options.cache).toBe("no-store");
  expect(options.redirect).toBe("manual");
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(await result.json()).toEqual([
    { id: 1, name: "A", venue: "B", startTimestamp: "2026-09-12T15:00:00Z" },
  ]);
});

test("creates a tournament by forwarding the exact body, content type and CSRF token", async () => {
  const body = '{"name":"Sunshine Classic","venue":"Jinks","startTimestamp":"2026-09-12T10:00:00-05:00"}';
  const created = { id: 7, name: "Sunshine Classic", venue: "Jinks", startTimestamp: "2026-09-12T15:00:00Z" };
  const fetch = vi.fn().mockResolvedValue(Response.json(created, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const result = await POST(
    new Request("http://localhost:3000/api/tournaments", { method: "POST", headers: forwardedHeaders, body }),
  );
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments");
  expect(options.method).toBe("POST");
  expect(options.body).toBe(body);
  expect(options.headers.get("content-type")).toBe("application/json");
  expect(options.headers.get("X-CSRF-TOKEN")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(options.headers.has("Authorization")).toBe(false);
  expect(result.status).toBe(201);
  expect(await result.json()).toEqual(created);
});

test.each([
  [400, { code: "INVALID_INPUT", message: "x", fields: [{ field: "name", message: "name is required" }] }],
  [401, { code: "UNAUTHENTICATED", message: "x" }],
  [403, { code: "FORBIDDEN", message: "x" }],
  [403, { code: "INVALID_CSRF", message: "x" }],
  [500, { code: "TOURNAMENT_SAVE_FAILED", message: "x" }],
])("passes the API's %i error through unchanged", async (status, payload) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(payload, { status })));
  const result = await POST(
    new Request("http://localhost:3000/api/tournaments", { method: "POST", body: "{}" }),
  );
  expect(result.status).toBe(status);
  expect(await result.json()).toEqual(payload);
  expect(result.headers.get("cache-control")).toBe("no-store");
});

test("opens one tournament by its numeric id", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ id: 7, name: "A", venue: "B", startTimestamp: "2026-09-12T15:00:00Z" }));
  vi.stubGlobal("fetch", fetch);
  const result = await getOne(
    new Request("http://localhost:3000/api/tournaments/7", { headers: forwardedHeaders }),
    { params: Promise.resolve({ id: "7" }) },
  );
  expect(fetch.mock.calls[0][0].toString()).toBe("http://localhost:8000/tournaments/7");
  expect(fetch.mock.calls[0][1].headers.get("cookie")).toBe("SESSION=abc");
  expect(result.status).toBe(200);
});

test("passes a not-found response through", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ code: "TOURNAMENT_NOT_FOUND", message: "x" }, { status: 404 })),
  );
  const result = await getOne(new Request("http://localhost:3000/api/tournaments/99"), {
    params: Promise.resolve({ id: "99" }),
  });
  expect(result.status).toBe(404);
  expect(await result.json()).toMatchObject({ code: "TOURNAMENT_NOT_FOUND" });
});

test.each(["abc", "1/../auth/me", "7%2F..", "..%2Fauth", "", "-1", "1.5", "7 ", "12345678901234567890"])(
  "rejects the id %j before anything is sent to the API",
  async (id) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await getOne(new Request("http://localhost:3000/api/tournaments/x"), {
      params: Promise.resolve({ id }),
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(result.status).toBe(400);
    expect(await result.json()).toMatchObject({ code: "INVALID_ID" });
    expect(result.headers.get("cache-control")).toBe("no-store");
  },
);

test("returns a safe, uncached gateway error when the API cannot be reached", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private host details")));
  const result = await GET(new Request("http://localhost:3000/api/tournaments"));
  expect(result.status).toBe(504);
  expect(result.headers.get("cache-control")).toBe("no-store");
  const text = await result.text();
  expect(text).not.toContain("private host details");
  expect(JSON.parse(text)).toEqual({
    code: "API_UNAVAILABLE",
    message: "The tournament service is temporarily unavailable.",
  });
});
test.each([
  { handler: patchEvent, method: "PATCH", body: '{"name":"Saved name"}', status: 200 },
  { handler: deleteEvent, method: "DELETE", body: undefined, status: 204 },
])("relays event $method with the scoped IDs and CSRF header", async ({ handler, method, body, status }) => {
  const upstream = status === 204 ? new Response(null, { status }) : Response.json({ name: "Saved name" });
  const fetch = vi.fn().mockResolvedValue(upstream);
  vi.stubGlobal("fetch", fetch);
  const result = await handler(
    new Request("http://localhost:3000/api/tournaments/7/events/41", { method, headers: forwardedHeaders, body }),
    { params: Promise.resolve({ id: "7", eventId: "41" }) },
  );
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments/7/events/41");
  expect(options.method).toBe(method);
  expect(options.body).toBe(body);
  expect(options.headers.get("x-csrf-token")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(result.status).toBe(status);
  if (status === 204) expect(await result.text()).toBe("");
});

test("rejects a malformed event ID before proxying mutations", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const result = await deleteEvent(
    new Request("http://localhost:3000/api/tournaments/7/events/x", { method: "DELETE" }),
    { params: Promise.resolve({ id: "7", eventId: "../42" }) },
  );
  expect(result.status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});
