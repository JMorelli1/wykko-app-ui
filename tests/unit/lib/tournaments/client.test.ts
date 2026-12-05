import { createTournamentClient } from "@/lib/tournaments/client";
import { afterEach, expect, test, vi } from "vitest";

const csrf = (token = "masked-token") =>
  Response.json({ token, headerName: "X-CSRF-TOKEN" });
const saved = {
  tournamentId: 7,
  name: "Sunshine Classic",
  venue: "Jinks Middle School",
  startTimestamp: "2026-09-12T15:00:00Z",
};
const request = {
  name: "Sunshine Classic",
  venue: "Jinks Middle School",
  startTimestamp: "2026-09-12T10:00:00-05:00",
};
afterEach(() => vi.unstubAllGlobals());

test("lists saved tournaments with a same-origin, uncached request", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([saved]));
  vi.stubGlobal("fetch", fetch);
  await expect(createTournamentClient().list()).resolves.toEqual([saved]);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("/api/tournaments");
  expect(options).toMatchObject({
    credentials: "same-origin",
    cache: "no-store",
  });
  expect(options.method).toBe("GET");
});

test("keeps the current API's tournamentId for list, details and create", async () => {
  const response = { ...saved, events: [] };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([response]))
    .mockResolvedValueOnce(Response.json(response))
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(response, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const client = createTournamentClient();
  await expect(client.list()).resolves.toEqual([saved]);
  await expect(client.get("7")).resolves.toEqual(saved);
  await expect(client.create(request)).resolves.toEqual(saved);
});

test("returns an empty list when nothing is saved", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json([])));
  await expect(createTournamentClient().list()).resolves.toEqual([]);
});

test("retrieves one tournament by id and keeps its UTC timestamp exactly as saved", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(saved));
  vi.stubGlobal("fetch", fetch);
  const tournament = await createTournamentClient().get("7");
  expect(fetch.mock.calls[0][0]).toBe("/api/tournaments/7");
  expect(tournament).toEqual(saved);
  expect(tournament.startTimestamp).toBe("2026-09-12T15:00:00Z");
});

test("encodes the id so it cannot change the request path", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(saved));
  vi.stubGlobal("fetch", fetch);
  await createTournamentClient().get("a/b");
  expect(fetch.mock.calls[0][0]).toBe("/api/tournaments/a%2Fb");
});

test("creates with the agreed JSON body and a CSRF token fetched first", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(saved, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  await expect(createTournamentClient().create(request)).resolves.toEqual(
    saved,
  );
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "/api/auth/csrf",
    "/api/tournaments",
  ]);
  const [, options] = fetch.mock.calls[1];
  expect(options).toMatchObject({
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": "masked-token",
    },
  });
  // Exactly the three agreed fields; the start carries its offset.
  expect(JSON.parse(options.body)).toEqual(request);
});

test("reuses its CSRF token for later creates", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(saved, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ ...saved, id: 8 }, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const client = createTournamentClient();
  await client.create(request);
  await client.create(request);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "/api/auth/csrf",
    "/api/tournaments",
    "/api/tournaments",
  ]);
});

test("refreshes a rejected CSRF token without repeating the create", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(
      Response.json({ code: "INVALID_CSRF" }, { status: 403 }),
    )
    .mockResolvedValueOnce(csrf("fresh"))
    .mockResolvedValueOnce(Response.json(saved, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const client = createTournamentClient();
  await expect(client.create(request)).rejects.toMatchObject({
    code: "INVALID_CSRF",
    status: 403,
  });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "/api/auth/csrf",
    "/api/tournaments",
    "/api/auth/csrf",
  ]);
  // The person resubmits and the fresh token is used.
  await client.create(request);
  expect(fetch.mock.calls[3][1].headers["X-CSRF-TOKEN"]).toBe("fresh");
});

test("forgets its token when the session has ended", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf("first"))
    .mockResolvedValueOnce(
      Response.json({ code: "UNAUTHENTICATED" }, { status: 401 }),
    )
    .mockResolvedValueOnce(csrf("second"))
    .mockResolvedValueOnce(Response.json(saved, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const client = createTournamentClient();
  await expect(client.create(request)).rejects.toMatchObject({
    code: "UNAUTHENTICATED",
    status: 401,
  });
  await client.create(request);
  expect(fetch.mock.calls[3][1].headers["X-CSRF-TOKEN"]).toBe("second");
});

test("keeps the API's per-field validation errors", async () => {
  const fields = [
    { field: "name", message: "name is required" },
    {
      field: "startTimestamp",
      message: "startTimestamp must be a valid ISO-8601 date-time",
    },
  ];
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json(
          {
            code: "INVALID_INPUT",
            message: "One or more tournament fields are invalid",
            fields,
          },
          { status: 400 },
        ),
      ),
  );
  await expect(createTournamentClient().create(request)).rejects.toMatchObject({
    code: "INVALID_INPUT",
    status: 400,
    fields,
  });
});

test.each([
  [404, "TOURNAMENT_NOT_FOUND"],
  [400, "INVALID_ID"],
  [403, "FORBIDDEN"],
  [401, "UNAUTHENTICATED"],
  [504, "API_UNAVAILABLE"],
])("reports HTTP %i %s with its code and status", async (status, code) => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(Response.json({ code, message: "x" }, { status })),
  );
  await expect(createTournamentClient().get("1")).rejects.toMatchObject({
    code,
    status,
  });
});

test("reports a failed save from the API", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json(
          { code: "TOURNAMENT_SAVE_FAILED", message: "x" },
          { status: 500 },
        ),
      ),
  );
  await expect(createTournamentClient().create(request)).rejects.toMatchObject({
    code: "TOURNAMENT_SAVE_FAILED",
    status: 500,
  });
});

test("rejects a malformed successful response", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json([{ id: "x" }])),
  );
  await expect(createTournamentClient().list()).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
});

test("rejects a created tournament that does not match the contract", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(Response.json({ id: 7 }, { status: 201 })),
  );
  await expect(createTournamentClient().create(request)).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
});

test.each([null, "not an error object", {}, { code: 401 }])(
  "treats an unreadable error body %j as an HTTP failure",
  async (body) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json(body, { status: 502 })),
    );
    await expect(createTournamentClient().list()).rejects.toMatchObject({
      code: "REQUEST_FAILED",
      status: 502,
    });
  },
);

test("reports a network failure as a connection error", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  await expect(createTournamentClient().list()).rejects.toMatchObject({
    code: "CONNECTION_ERROR",
  });
});

test("does not post when the CSRF token cannot be fetched", async () => {
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError("offline"));
  vi.stubGlobal("fetch", fetch);
  await expect(createTournamentClient().create(request)).rejects.toMatchObject({
    code: "CONNECTION_ERROR",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("does not post when the CSRF response is invalid", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ token: "", headerName: "X-CSRF-TOKEN" }),
    );
  vi.stubGlobal("fetch", fetch);
  await expect(createTournamentClient().create(request)).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("closes a tournament with CSRF and verifies the returned CLOSED status", async () => {
  const closed = { ...saved, status: "CLOSED" as const };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(closed, { status: 200 }));
  vi.stubGlobal("fetch", fetch);

  await expect(createTournamentClient().close(7)).resolves.toEqual(closed);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "/api/auth/csrf",
    "/api/tournaments/7/close",
  ]);
  expect(fetch.mock.calls[1][1]).toMatchObject({
    method: "POST",
    headers: { "X-CSRF-TOKEN": "masked-token" },
  });
});

test("rejects a close response that does not report CLOSED for the requested tournament", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json({ ...saved, status: "ACTIVE" }, { status: 200 }),
      ),
  );
  await expect(createTournamentClient().close(7)).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
});

test("reports un-posted events conflict when closing a tournament", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json(
          {
            code: "TOURNAMENT_EVENTS_NOT_POSTED",
            message:
              "Post the results for every event before closing the tournament.",
          },
          { status: 409 },
        ),
      ),
  );
  await expect(createTournamentClient().close(7)).rejects.toMatchObject({
    code: "TOURNAMENT_EVENTS_NOT_POSTED",
    status: 409,
  });
});

test("activates a tournament with CSRF and verifies the returned ACTIVE status", async () => {
  const active = { ...saved, status: "ACTIVE" as const };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(active));
  vi.stubGlobal("fetch", fetch);

  await expect(createTournamentClient().activate(7)).resolves.toEqual(active);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "/api/auth/csrf",
    "/api/tournaments/7/activate",
  ]);
  expect(fetch.mock.calls[1][1]).toMatchObject({
    method: "POST",
    headers: { "X-CSRF-TOKEN": "masked-token" },
  });
});

test("reports the API's conflict when another tournament is already active", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json(
          {
            code: "ACTIVE_TOURNAMENT_EXISTS",
            message:
              "Close the active tournament before activating another one.",
          },
          { status: 409 },
        ),
      ),
  );
  await expect(createTournamentClient().activate(7)).rejects.toMatchObject({
    code: "ACTIVE_TOURNAMENT_EXISTS",
    status: 409,
  });
});

test("edits by sending only the given fields with PATCH", async () => {
  const edited = { ...saved, name: "Renamed" };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(csrf())
    .mockResolvedValueOnce(Response.json(edited));
  vi.stubGlobal("fetch", fetch);
  await expect(
    createTournamentClient().edit(7, { name: "Renamed" }),
  ).resolves.toEqual(edited);
  const [url, options] = fetch.mock.calls[1];
  expect(url).toBe("/api/tournaments/7");
  expect(options).toMatchObject({
    method: "PATCH",
    headers: { "X-CSRF-TOKEN": "masked-token" },
  });
  expect(JSON.parse(options.body)).toEqual({ name: "Renamed" });
});

test("rejects an edit response for a different tournament", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(Response.json({ ...saved, tournamentId: 8 })),
  );
  await expect(
    createTournamentClient().edit(7, { name: "Renamed" }),
  ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
