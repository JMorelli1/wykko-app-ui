// @vitest-environment node
import { POST as closeTournament } from "@/app/api/tournaments/[id]/close/route";
import { GET as availableRings } from "@/app/api/tournaments/[id]/events/[eventId]/available-rings/route";
import { DELETE as deleteEntry } from "@/app/api/tournaments/[id]/events/[eventId]/entries/[entryId]/route";
import {
  POST as addEntry,
  GET as getEntries,
} from "@/app/api/tournaments/[id]/events/[eventId]/entries/route";
import { DELETE as deleteEvent } from "@/app/api/tournaments/[id]/events/[eventId]/route";
import { PATCH as assignScorekeeper } from "@/app/api/tournaments/[id]/events/assignScorekeeper/route";
import { PATCH as assignRing } from "@/app/api/tournaments/[id]/events/assignToRing/route";
import * as eventsRoute from "@/app/api/tournaments/[id]/events/route";
import {
  DELETE as deleteRing,
  PATCH as updateRing,
} from "@/app/api/tournaments/[id]/rings/[ringId]/route";
import {
  POST as createRing,
  GET as getRings,
} from "@/app/api/tournaments/[id]/rings/route";
import {
  GET as getOne,
  PATCH as patchTournament,
} from "@/app/api/tournaments/[id]/route";
import { GET, POST } from "@/app/api/tournaments/route";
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

const forwardedHeaders = {
  cookie: "SESSION=abc; unrelated=secret",
  "X-CSRF-TOKEN": "masked",
  "Content-Type": "application/json",
  "X-Forwarded-Host": "attacker.example",
  Authorization: "Bearer unrelated-token",
};

test("lists tournaments through the session cookie and returns the API response uncached", async () => {
  const fetch = vi.fn().mockResolvedValue(
    Response.json([
      {
        id: 1,
        name: "A",
        venue: "B",
        startTimestamp: "2026-09-12T15:00:00Z",
      },
    ]),
  );
  vi.stubGlobal("fetch", fetch);
  const result = await GET(
    new Request("http://localhost:3000/api/tournaments", {
      headers: forwardedHeaders,
    }),
  );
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
  const body =
    '{"name":"Sunshine Classic","venue":"Jinks","startTimestamp":"2026-09-12T10:00:00-05:00"}';
  const created = {
    id: 7,
    name: "Sunshine Classic",
    venue: "Jinks",
    startTimestamp: "2026-09-12T15:00:00Z",
  };
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json(created, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const result = await POST(
    new Request("http://localhost:3000/api/tournaments", {
      method: "POST",
      headers: forwardedHeaders,
      body,
    }),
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
  [
    400,
    {
      code: "INVALID_INPUT",
      message: "x",
      fields: [{ field: "name", message: "name is required" }],
    },
  ],
  [401, { code: "UNAUTHENTICATED", message: "x" }],
  [403, { code: "FORBIDDEN", message: "x" }],
  [403, { code: "INVALID_CSRF", message: "x" }],
  [500, { code: "TOURNAMENT_SAVE_FAILED", message: "x" }],
])("passes the API's %i error through unchanged", async (status, payload) => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json(payload, { status })),
  );
  const result = await POST(
    new Request("http://localhost:3000/api/tournaments", {
      method: "POST",
      body: "{}",
    }),
  );
  expect(result.status).toBe(status);
  expect(await result.json()).toEqual(payload);
  expect(result.headers.get("cache-control")).toBe("no-store");
});

test("opens one tournament by its numeric id", async () => {
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      id: 7,
      name: "A",
      venue: "B",
      startTimestamp: "2026-09-12T15:00:00Z",
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const result = await getOne(
    new Request("http://localhost:3000/api/tournaments/7", {
      headers: forwardedHeaders,
    }),
    { params: Promise.resolve({ id: "7" }) },
  );
  expect(fetch.mock.calls[0][0].toString()).toBe(
    "http://localhost:8000/tournaments/7",
  );
  expect(fetch.mock.calls[0][1].headers.get("cookie")).toBe("SESSION=abc");
  expect(result.status).toBe(200);
});

test.each([
  ["events", eventsRoute.GET],
  ["rings", getRings],
] as const)(
  "relays the %s collection with the current session",
  async (collection, handler) => {
    const fetch = vi.fn().mockResolvedValue(Response.json([]));
    vi.stubGlobal("fetch", fetch);
    const result = await handler(
      new Request(`http://localhost:3000/api/tournaments/7/${collection}`, {
        headers: forwardedHeaders,
      }),
      { params: Promise.resolve({ id: "7" }) },
    );
    expect(fetch.mock.calls[0][0].toString()).toBe(
      `http://localhost:8000/tournaments/7/${collection}`,
    );
    expect(fetch.mock.calls[0][1].headers.get("cookie")).toBe("SESSION=abc");
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toEqual([]);
  },
);

test("passes a not-found response through", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "TOURNAMENT_NOT_FOUND", message: "x" },
          { status: 404 },
        ),
      ),
  );
  const result = await getOne(
    new Request("http://localhost:3000/api/tournaments/99"),
    {
      params: Promise.resolve({ id: "99" }),
    },
  );
  expect(result.status).toBe(404);
  expect(await result.json()).toMatchObject({ code: "TOURNAMENT_NOT_FOUND" });
});

test.each([
  { method: "POST", suffix: "", status: 201, handler: createRing },
  { method: "PATCH", suffix: "/3", status: 200, handler: updateRing },
])(
  "forwards a ring $method with the original body and CSRF token",
  async ({ method, suffix, status, handler }) => {
    const saved = {
      ringId: 3,
      tournamentId: 7,
      name: "Ring A",
      location: null,
    };
    const fetch = vi.fn().mockResolvedValue(Response.json(saved, { status }));
    vi.stubGlobal("fetch", fetch);
    const body = '{"name":"Ring A"}';
    const response = await handler(
      new Request(`http://localhost:3000/api/tournaments/7/rings${suffix}`, {
        method,
        headers: forwardedHeaders,
        body,
      }),
      { params: Promise.resolve({ id: "7", ringId: "3" }) },
    );
    const [url, options] = fetch.mock.calls[0];
    expect(url.toString()).toBe(
      `http://localhost:8000/tournaments/7/rings${suffix}`,
    );
    expect(options).toMatchObject({ method, body });
    expect(options.headers.get("x-csrf-token")).toBe("masked");
    expect(options.headers.get("cookie")).toBe("SESSION=abc");
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(saved);
  },
);

test("forwards ring deletion and returns an empty 204 response", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const response = await deleteRing(
    new Request("http://localhost:3000/api/tournaments/7/rings/3", {
      method: "DELETE",
      headers: forwardedHeaders,
    }),
    { params: Promise.resolve({ id: "7", ringId: "3" }) },
  );
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments/7/rings/3");
  expect(options.method).toBe("DELETE");
  expect(options.headers.get("x-csrf-token")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(response.status).toBe(204);
  expect(await response.text()).toBe("");
});

test.each([
  { id: "bad", ringId: "3" },
  { id: "7", ringId: "bad" },
  { id: "7", ringId: "0" },
])("rejects invalid ring write IDs before forwarding them", async (params) => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await updateRing(
    new Request("http://localhost:3000/api/tournaments/7/rings/3", {
      method: "PATCH",
      body: "{}",
    }),
    { params: Promise.resolve(params) },
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVALID_ID" });
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  "abc",
  "1/../auth/me",
  "7%2F..",
  "..%2Fauth",
  "",
  "-1",
  "1.5",
  "7 ",
  "12345678901234567890",
])("rejects the id %j before anything is sent to the API", async (id) => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const result = await getOne(
    new Request("http://localhost:3000/api/tournaments/x"),
    {
      params: Promise.resolve({ id }),
    },
  );
  expect(fetch).not.toHaveBeenCalled();
  expect(result.status).toBe(400);
  expect(await result.json()).toMatchObject({ code: "INVALID_ID" });
  expect(result.headers.get("cache-control")).toBe("no-store");
});

test("returns a safe, uncached gateway error when the API cannot be reached", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("private host details")),
  );
  const result = await GET(
    new Request("http://localhost:3000/api/tournaments"),
  );
  expect(result.status).toBe(504);
  expect(result.headers.get("cache-control")).toBe("no-store");
  const text = await result.text();
  expect(text).not.toContain("private host details");
  expect(JSON.parse(text)).toEqual({
    code: "API_UNAVAILABLE",
    message: "The tournament service is temporarily unavailable.",
  });
});

test("POST on the events collection forwards the create request and returns 201", async () => {
  const body = '{"name":"Junior Forms","judgeCount":7}';
  const created = {
    eventId: 5,
    tournamentId: 7,
    name: "Junior Forms",
    judgeCount: 7,
    ring: null,
    status: "SETUP",
  };
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json(created, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const request = new Request(
    "http://localhost:3000/api/tournaments/7/events",
    {
      method: "POST",
      headers: forwardedHeaders,
      body,
    },
  );
  // Next.js returns 405 when a route does not export the requested method.
  const result =
    "POST" in eventsRoute && typeof eventsRoute.POST === "function"
      ? await eventsRoute.POST(request, {
          params: Promise.resolve({ id: "7" }),
        })
      : new Response(null, { status: 405 });

  expect(result.status).toBe(201);
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments/7/events");
  expect(options.method).toBe("POST");
  expect(options.body).toBe(body);
  expect(options.headers.get("x-csrf-token")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(await result.json()).toEqual(created);
});

test.each([
  {
    method: "GET",
    suffix: "/41/entries",
    body: undefined,
    handler: getEntries,
  },
  {
    method: "GET",
    suffix: "/41/available-rings",
    body: undefined,
    handler: availableRings,
  },
  {
    method: "POST",
    suffix: "/41/entries",
    body: '{"registrationId":2}',
    handler: addEntry,
  },
  {
    method: "PATCH",
    suffix: "/assignToRing",
    body: '{"eventId":41,"ringId":8}',
    handler: assignRing,
  },
  {
    method: "PATCH",
    suffix: "/assignScorekeeper",
    body: '{"eventId":41,"scorekeeperId":2}',
    handler: assignScorekeeper,
  },
  {
    method: "PATCH",
    suffix: "/assignScorekeeper",
    body: '{"eventId":41,"scorekeeperId":null}',
    handler: assignScorekeeper,
  },
])(
  "forwards $method on the event $suffix endpoint",
  async ({ method, suffix, body, handler }) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    const result = await handler(
      new Request(`http://localhost:3000/api/tournaments/7/events${suffix}`, {
        method,
        headers: forwardedHeaders,
        body,
      }),
      { params: Promise.resolve({ id: "7", eventId: "41" }) },
    );
    const [url, options] = fetch.mock.calls[0];
    expect(url.toString()).toBe(
      `http://localhost:8000/tournaments/7/events${suffix}`,
    );
    expect(options).toMatchObject({ method, body });
    expect(options.headers.get("cookie")).toBe("SESSION=abc");
    expect(options.headers.get("x-csrf-token")).toBe("masked");
    expect(await result.json()).toEqual({ ok: true });
  },
);

test("rejects an invalid event identifier on the entries route", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const result = await getEntries(new Request("http://localhost:3000"), {
    params: Promise.resolve({ id: "7", eventId: "0" }),
  });
  expect(result.status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([200, 204, 409])(
  "relays event deletion for an upstream %i response",
  async (status) => {
    const conflict = {
      code: "EVENT_DELETE_BLOCKED",
      message: "The event has entries.",
    };
    const upstream =
      status === 409
        ? Response.json(conflict, { status })
        : new Response(
            status === 200 ? "Event 41 deleted successfully." : null,
            { status },
          );
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(upstream));
    const result = await deleteEvent(
      new Request("http://localhost:3000/api/tournaments/7/events/41", {
        method: "DELETE",
        headers: forwardedHeaders,
      }),
      { params: Promise.resolve({ id: "7", eventId: "41" }) },
    );
    if (status === 409) {
      expect(result.status).toBe(409);
      expect(await result.json()).toEqual(conflict);
    } else {
      expect(result.status).toBe(204);
      expect(await result.text()).toBe("");
    }
  },
);

test("forwards DELETE for one event entry and relays 204", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const result = await deleteEntry(
    new Request(
      "http://localhost:3000/api/tournaments/7/events/41/entries/100",
      {
        method: "DELETE",
        headers: forwardedHeaders,
      },
    ),
    { params: Promise.resolve({ id: "7", eventId: "41", entryId: "100" }) },
  );
  expect(result.status).toBe(204);
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe(
    "http://localhost:8000/tournaments/7/events/41/entries/100",
  );
  expect(options.method).toBe("DELETE");
  expect(options.headers.get("x-csrf-token")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
});

test("relays a posted-event conflict when removing an entry", async () => {
  const body = { code: "EVENT_POSTED", message: "Posted." };
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json(body, { status: 409 })),
  );
  const result = await deleteEntry(
    new Request("http://localhost:3000", {
      method: "DELETE",
      headers: forwardedHeaders,
    }),
    { params: Promise.resolve({ id: "7", eventId: "41", entryId: "100" }) },
  );
  expect(result.status).toBe(409);
  expect(await result.json()).toEqual(body);
});

test.each(["0", "abc", "1/2"])(
  "rejects invalid entry id %s",
  async (entryId) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await deleteEntry(
      new Request("http://localhost:3000", { method: "DELETE" }),
      { params: Promise.resolve({ id: "7", eventId: "41", entryId }) },
    );
    expect(result.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  },
);

test("forwards tournament closure with CSRF token and relays 409 conflicts", async () => {
  const conflict = {
    code: "TOURNAMENT_EVENTS_NOT_POSTED",
    message: "Post the results for every event before closing the tournament.",
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(conflict, { status: 409 }));
  vi.stubGlobal("fetch", fetch);

  const response = await closeTournament(
    new Request("http://localhost:3000/api/tournaments/7/close", {
      method: "POST",
      headers: forwardedHeaders,
    }),
    { params: Promise.resolve({ id: "7" }) },
  );

  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments/7/close");
  expect(options.method).toBe("POST");
  expect(options.headers.get("x-csrf-token")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual(conflict);
});

test("rejects an invalid tournament id on close before calling the API", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await closeTournament(
    new Request("http://localhost:3000/api/tournaments/bad/close", {
      method: "POST",
    }),
    { params: Promise.resolve({ id: "bad" }) },
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVALID_ID" });
  expect(fetch).not.toHaveBeenCalled();
});

test("forwards a tournament edit with its exact body and CSRF token", async () => {
  const body = '{"name":"Renamed"}';
  const saved = {
    tournamentId: 7,
    name: "Renamed",
    venue: "B",
    startTimestamp: "2026-09-12T15:00:00Z",
  };
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(saved));
  vi.stubGlobal("fetch", fetch);

  const response = await patchTournament(
    new Request("http://localhost:3000/api/tournaments/7", {
      method: "PATCH",
      headers: forwardedHeaders,
      body,
    }),
    { params: Promise.resolve({ id: "7" }) },
  );

  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/tournaments/7");
  expect(options.method).toBe("PATCH");
  expect(options.body).toBe(body);
  expect(options.headers.get("x-csrf-token")).toBe("masked");
  expect(options.headers.get("cookie")).toBe("SESSION=abc");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(saved);
});

test("rejects an invalid tournament id on edit before calling the API", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await patchTournament(
    new Request("http://localhost:3000/api/tournaments/bad", {
      method: "PATCH",
      body: "{}",
    }),
    { params: Promise.resolve({ id: "bad" }) },
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVALID_ID" });
  expect(fetch).not.toHaveBeenCalled();
});
