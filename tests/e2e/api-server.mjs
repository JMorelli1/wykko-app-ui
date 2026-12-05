// Test-only contract simulator. Never imported by the application.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.SIM_PORT ?? 8001);
const sessions = new Map();
// Tournaments are shared by every session, like the real API's database.
let tournaments = [];
let nextTournamentId = 1;
let competitors = [];
let nextRegistrationId = 1;
let rings = [];
let nextRingId = 1;
let scorekeepers = new Map();
let nextScorekeeperId = 1;
let failNextTournamentSave = false;

const cookie = (id, age) =>
  `SESSION=${id}; HttpOnly; SameSite=Lax; Path=/${age === undefined ? "" : `; Max-Age=${age}`}`;
const json = (response, status, body, cookies = []) => {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...(cookies.length ? { "Set-Cookie": cookies } : {}),
  });
  response.end(status === 204 ? undefined : JSON.stringify(body));
};
const fail = (response, status, code) =>
  json(response, status, { code, message: "Request failed" });

const MANAGE_TOURNAMENTS = "tournaments:manage";
const READ_RINGS = "rings:read";
const MANAGE_RINGS = "rings:manage";
const START_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** The instant (ms) of an ISO-8601 date-time that carries an offset, or undefined if it is not valid. */
function parseStart(value) {
  const match = typeof value === "string" ? START_PATTERN.exec(value) : null;
  if (!match) return undefined;
  const [year, month, day, hour, minute, second = 0] = match
    .slice(1, 7)
    .map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) return undefined;
  if (hour > 23 || minute > 59 || second > 59) return undefined;
  let offsetMinutes = 0;
  if (match[7] !== "Z") {
    const sign = match[7][0] === "-" ? -1 : 1;
    const [offsetHours, offsetMins] = match[7].slice(1).split(":").map(Number);
    if (offsetHours > 18 || offsetMins > 59) return undefined;
    offsetMinutes = sign * (offsetHours * 60 + offsetMins);
  }
  return (
    Date.UTC(year, month - 1, day, hour, minute, second) -
    offsetMinutes * 60_000
  );
}
const asUtc = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");
const publicTournament = (t) => ({
  tournamentId: t.id,
  name: t.name,
  venue: t.venue,
  startTimestamp: asUtc(t.startMs),
  ...(t.status ? { status: t.status } : {}),
});

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  if (url.pathname === "/health") return json(response, 200, { ready: true });
  const id = request.headers.cookie
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith("SESSION="))
    ?.slice(8);
  let session = sessions.get(id);
  let body = "";
  for await (const chunk of request) body += chunk;

  if (url.pathname === "/__test/session" && request.method === "POST") {
    const { sessionId, action } = JSON.parse(body);
    const target = sessions.get(sessionId);
    if (!target) return fail(response, 404, "MISSING_SESSION");
    if (action === "expire")
      target.account.expiresAt = new Date(Date.now() - 1000).toISOString();
    if (action === "csrf") target.csrf = randomUUID();
    if (action === "offline") target.offline = true;
    if (action === "online") target.offline = false;
    if (action === "forbidSession") target.forbidden = true;
    if (action === "allowSession") target.forbidden = false;
    if (action === "forbidLogout") target.forbidLogout = true;
    if (action === "allowLogout") target.forbidLogout = false;
    return json(response, 200, { ok: true });
  }

  // Test hook for tournament state: reset, failNextSave, or seed existing tournaments.
  if (url.pathname === "/__test/tournaments" && request.method === "POST") {
    const { action, tournaments: seeded = [] } = JSON.parse(body || "{}");
    if (action === "reset") {
      tournaments = [];
      competitors = [];
      nextRegistrationId = 1;
      rings = [];
      nextRingId = 1;
      scorekeepers = new Map();
      nextScorekeeperId = 1;
      nextTournamentId = 1;
      failNextTournamentSave = false;
    }
    if (action === "failNextSave") failNextTournamentSave = true;
    if (action === "seed") {
      for (const { name, venue, startTimestamp, status } of seeded) {
        tournaments.push({
          id: nextTournamentId++,
          name,
          venue,
          startMs: parseStart(startTimestamp),
          ...(status ? { status } : {}),
        });
      }
    }
    return json(response, 200, { ok: true, count: tournaments.length });
  }

  if (url.pathname === "/auth/csrf" && request.method === "GET") {
    let sessionId = id;
    if (!session) {
      sessionId = randomUUID();
      session = { csrf: randomUUID() };
      sessions.set(sessionId, session);
    }
    if (session.failCsrf) return fail(response, 503, "API_UNAVAILABLE");
    const remaining = session.account
      ? Math.max(
          0,
          Math.floor(
            (Date.parse(session.account.expiresAt) - Date.now()) / 1000,
          ),
        )
      : undefined;
    return json(
      response,
      200,
      { token: `${session.csrf}:${randomUUID()}`, headerName: "X-CSRF-TOKEN" },
      [cookie(sessionId, remaining)],
    );
  }

  if (
    request.method === "POST" &&
    ["/auth/login", "/auth/logout"].includes(url.pathname)
  ) {
    if (
      !session ||
      request.headers["x-csrf-token"]?.split(":")[0] !== session.csrf
    )
      return fail(response, 403, "INVALID_CSRF");
    if (url.pathname === "/auth/login") {
      if (
        !request.headers["content-type"]?.startsWith(
          "application/x-www-form-urlencoded",
        )
      )
        return fail(response, 400, "INVALID_INPUT");
      const form = new URLSearchParams(body);
      const email = form.get("email");
      if (
        form.get("password") !== "test-password" ||
        ![
          "admin@example.com",
          "second-admin@example.com",
          "scorekeeper@example.com",
          "csrf-failure@example.com",
          "short@example.com",
        ].includes(email)
      )
        return fail(response, 401, "INVALID_CREDENTIALS");
      const accountRole =
        email === "scorekeeper@example.com" ? "scorekeeper" : "admin";
      const lifetime = email === "short@example.com" ? 4_000 : 28_800_000;
      const account = {
        id: randomUUID(),
        firstName: "Alex",
        // Match the live API's demo-account shape, including the nullable name.
        lastName: accountRole === "admin" ? null : "Morgan",
        email,
        accountRole,
        permissions:
          accountRole === "admin"
            ? ["users:read", MANAGE_TOURNAMENTS, READ_RINGS, MANAGE_RINGS]
            : [READ_RINGS],
        expiresAt: new Date(Date.now() + lifetime).toISOString(),
      };
      sessions.delete(id);
      const rotated = randomUUID();
      sessions.set(rotated, {
        csrf: randomUUID(),
        account,
        failCsrf: email === "csrf-failure@example.com",
      });
      return json(response, 200, account, [
        cookie(rotated, Math.floor(lifetime / 1000)),
        "proxy-check=separate; Path=/; SameSite=Lax",
      ]);
    }
    if (session.forbidLogout) return fail(response, 403, "FORBIDDEN");
    sessions.delete(id);
    return json(response, 204, undefined, [cookie("", 0)]);
  }

  if (url.pathname === "/auth/me" && ["GET", "HEAD"].includes(request.method)) {
    if (session?.offline) return fail(response, 503, "API_UNAVAILABLE");
    if (session?.forbidden) return fail(response, 403, "FORBIDDEN");
    if (
      !session?.account ||
      Date.parse(session.account.expiresAt) <= Date.now()
    )
      return fail(response, 401, "UNAUTHENTICATED");
    return json(response, 200, session.account);
  }

  if (url.pathname === "/me/assigned-tournaments" && request.method === "GET") {
    if (!session?.account) return fail(response, 401, "UNAUTHENTICATED");
    if (session.account.accountRole !== "scorekeeper")
      return fail(response, 403, "FORBIDDEN");
    return json(response, 200, []);
  }

  const userRoute = /^\/users(?:\/(\d+)(\/password)?)?$/.exec(url.pathname);
  if (userRoute) {
    if (!session?.account) return fail(response, 401, "UNAUTHENTICATED");
    if (session.account.accountRole !== "admin")
      return fail(response, 403, "FORBIDDEN");
    const method = request.method;
    if (
      method !== "GET" &&
      request.headers["x-csrf-token"]?.split(":")[0] !== session.csrf
    )
      return fail(response, 403, "INVALID_CSRF");

    const [, userId, passwordPath] = userRoute;
    if (!userId && method === "GET") {
      if (url.searchParams.get("role") !== "scorekeeper")
        return fail(response, 400, "INVALID_INPUT");
      return json(response, 200, [...scorekeepers.values()]);
    }
    const input = body ? JSON.parse(body) : {};
    const profileFields = ["firstName", "lastName", "email"];
    const nonblank = (value) => typeof value === "string" && value.trim();

    if (!userId && method === "POST") {
      if (
        input.accountRole !== "SCOREKEEPER" ||
        ![...profileFields, "initialPassword"].every((field) =>
          nonblank(input[field]),
        )
      )
        return fail(response, 400, "INVALID_INPUT");
      const account = {
        ...Object.fromEntries(
          profileFields.map((field) => [field, input[field]]),
        ),
        id: nextScorekeeperId++,
        accountRole: "scorekeeper",
        permissions: ["tournaments:read"],
        createdAt: new Date().toISOString(),
      };
      scorekeepers.set(account.id, account);
      return json(response, 201, account);
    }

    const account = scorekeepers.get(Number(userId));
    if (!account) return fail(response, 404, "USER_NOT_FOUND");
    if (passwordPath && method === "POST") {
      if (!nonblank(input.password) || Object.keys(input).length !== 1)
        return fail(response, 400, "INVALID_INPUT");
      return json(response, 204);
    }
    if (!passwordPath && method === "GET") return json(response, 200, account);
    if (!passwordPath && method === "PATCH") {
      if (
        !Object.keys(input).every(
          (field) => profileFields.includes(field) && nonblank(input[field]),
        )
      )
        return fail(response, 400, "INVALID_INPUT");
      Object.assign(account, input);
      return json(response, 200, account);
    }
    if (!passwordPath && method === "DELETE") {
      scorekeepers.delete(account.id);
      return json(response, 204);
    }
    return fail(response, 405, "METHOD_NOT_ALLOWED");
  }

  const registrationRoute =
    /^\/tournaments\/(\d+)\/competitors(?:\/(\d+))?$/.exec(url.pathname);
  if (registrationRoute) {
    if (
      !session?.account ||
      Date.parse(session.account.expiresAt) <= Date.now()
    )
      return fail(response, 401, "UNAUTHENTICATED");
    if (session.account.accountRole !== "admin")
      return fail(response, 403, "FORBIDDEN");
    if (
      request.method !== "GET" &&
      request.headers["x-csrf-token"]?.split(":")[0] !== session.csrf
    )
      return fail(response, 403, "INVALID_CSRF");
    const tournamentId = Number(registrationRoute[1]);
    const registrationId = Number(registrationRoute[2]);
    if (!tournaments.some((t) => t.id === tournamentId))
      return fail(response, 404, "TOURNAMENT_NOT_FOUND");
    const found = competitors.find(
      (c) =>
        c.tournamentId === tournamentId && c.registrationId === registrationId,
    );
    if (registrationRoute[2] && !found)
      return fail(response, 404, "REGISTRATION_NOT_FOUND");
    if (request.method === "GET")
      return json(
        response,
        200,
        registrationRoute[2]
          ? found
          : competitors.filter((c) => c.tournamentId === tournamentId),
      );
    if (request.method === "DELETE" && found) {
      competitors = competitors.filter((c) => c !== found);
      return json(response, 204);
    }
    if (["POST", "PATCH"].includes(request.method)) {
      const input = JSON.parse(body || "{}");
      const fields = ["firstName", "lastName"]
        .filter(
          (key) =>
            typeof input[key] !== "string" ||
            !input[key].trim() ||
            input[key].trim().length > 100,
        )
        .map((field) => ({ field, message: "Enter a valid name." }));
      if (fields.length)
        return json(response, 400, {
          code: "INVALID_INPUT",
          message: "Check the registration.",
          fields,
        });
      if (found) {
        Object.assign(found, {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
        });
        return json(response, 200, found);
      }
      const saved = {
        registrationId: nextRegistrationId++,
        tournamentId,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email: null,
      };
      competitors.push(saved);
      return json(response, 201, saved);
    }
    return fail(response, 405, "METHOD_NOT_ALLOWED");
  }

  // ---- tournaments: same status codes and bodies as the live API ----
  const tournamentRoute =
    url.pathname === "/tournaments"
      ? "collection"
      : url.pathname.startsWith("/tournaments/")
        ? "item"
        : undefined;
  if (tournamentRoute) {
    const [, , idText, collection, ...rest] = url.pathname.split("/");
    const isRead = request.method === "GET";
    const isCreate =
      request.method === "POST" && tournamentRoute === "collection";
    const isClose =
      request.method === "POST" &&
      tournamentRoute === "item" &&
      collection === "close" &&
      rest.length === 0;
    const isActivate =
      request.method === "POST" &&
      tournamentRoute === "item" &&
      collection === "activate" &&
      rest.length === 0;
    const isExport =
      isRead &&
      tournamentRoute === "item" &&
      collection === "results" &&
      rest.length === 1 &&
      rest[0] === "export";
    const isEdit =
      request.method === "PATCH" &&
      tournamentRoute === "item" &&
      collection === undefined;
    const isRingWrite =
      collection === "rings" &&
      ((request.method === "POST" && rest.length === 0) ||
        (["PATCH", "DELETE"].includes(request.method) && rest.length === 1));
    if (
      !isRead &&
      !isCreate &&
      !isEdit &&
      !isClose &&
      !isActivate &&
      !isRingWrite
    )
      return fail(response, 403, "FORBIDDEN");
    // Like the live security chain: CSRF for writes, then sign-in, then permission.
    if (
      (isCreate || isEdit || isClose || isActivate || isRingWrite) &&
      (!session ||
        request.headers["x-csrf-token"]?.split(":")[0] !== session.csrf)
    )
      return fail(response, 403, "INVALID_CSRF");
    if (
      !session?.account ||
      Date.parse(session.account.expiresAt) <= Date.now()
    )
      return fail(response, 401, "UNAUTHENTICATED");
    const permission =
      collection === "rings"
        ? isRingWrite
          ? MANAGE_RINGS
          : READ_RINGS
        : MANAGE_TOURNAMENTS;
    if (!session.account.permissions.includes(permission))
      return fail(response, 403, "FORBIDDEN");

    if (collection === "rings") {
      const [ringIdText] = rest;
      if (!/^\d+$/.test(idText) || (ringIdText && !/^\d+$/.test(ringIdText)))
        return fail(response, 400, "INVALID_ID");
      const tournamentId = Number(idText);
      if (!tournaments.some((tournament) => tournament.id === tournamentId))
        return fail(response, 404, "TOURNAMENT_NOT_FOUND");
      const scoped = rings.filter((ring) => ring.tournamentId === tournamentId);
      const existing = scoped.find(
        (ring) => ring.ringId === Number(ringIdText),
      );
      if (ringIdText && !existing) return fail(response, 404, "RING_NOT_FOUND");
      if (isRead) return json(response, 200, existing ?? scoped);
      if (request.method === "DELETE") {
        rings = rings.filter((ring) => ring !== existing);
        return json(response, 204);
      }
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return fail(response, 400, "INVALID_INPUT");
      }
      const name = input?.name;
      const location = input?.location;
      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.length > 255 ||
        name.includes("\0")
      )
        return json(response, 400, {
          code: "INVALID_INPUT",
          message: "Check the ring name.",
          fields: [{ field: "name", message: "Enter a valid ring name." }],
        });
      if (
        location != null &&
        (typeof location !== "string" ||
          location.length > 255 ||
          location.includes("\0"))
      )
        return json(response, 400, {
          code: "INVALID_INPUT",
          message: "Check the location.",
          fields: [{ field: "location", message: "Enter a valid location." }],
        });
      if (existing) {
        existing.name = name;
        if (location != null) existing.location = location;
        return json(response, 200, existing);
      }
      const saved = {
        ringId: nextRingId++,
        name,
        tournamentId,
        location: location ?? null,
      };
      rings.push(saved);
      return json(response, 201, saved);
    }

    if (isCreate) {
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return fail(response, 400, "INVALID_INPUT");
      }
      const fields = [];
      for (const key of ["name", "venue"]) {
        const value = input?.[key];
        if (typeof value !== "string" || value.trim() === "")
          fields.push({ field: key, message: `${key} is required` });
        else if (value.length > 255)
          fields.push({
            field: key,
            message: `${key} must be at most 255 characters`,
          });
      }
      const startMs = parseStart(input?.startTimestamp);
      if (input?.startTimestamp == null || input.startTimestamp === "")
        fields.push({
          field: "startTimestamp",
          message: "startTimestamp is required",
        });
      else if (startMs === undefined)
        fields.push({
          field: "startTimestamp",
          message:
            "startTimestamp must be a valid ISO-8601 date-time with an explicit offset, e.g. 2026-09-12T10:00:00-05:00 or 2026-09-12T15:00:00Z",
        });
      if (fields.length)
        return json(response, 400, {
          code: "INVALID_INPUT",
          message: "One or more tournament fields are invalid",
          fields,
        });
      if (failNextTournamentSave) {
        failNextTournamentSave = false;
        return fail(response, 500, "TOURNAMENT_SAVE_FAILED");
      }
      const saved = {
        id: nextTournamentId++,
        name: input.name.trim(),
        venue: input.venue.trim(),
        startMs,
      };
      tournaments.push(saved);
      return json(response, 201, publicTournament(saved));
    }

    if (tournamentRoute === "collection") {
      const latestFirst = [...tournaments].sort(
        (a, b) => b.startMs - a.startMs || b.id - a.id,
      );
      return json(response, 200, latestFirst.map(publicTournament));
    }
    if (isExport) {
      if (!/^\d+$/.test(idText)) return fail(response, 400, "INVALID_ID");
      const exported = tournaments.find((t) => t.id === Number(idText));
      if (!exported) return fail(response, 404, "TOURNAMENT_NOT_FOUND");
      if (exported.status !== "CLOSED")
        return fail(response, 409, "TOURNAMENT_NOT_CLOSED");
      response.writeHead(200, {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${exported.name.replace(/[^\w -]/g, "_")} Results.xlsx"`,
        "Cache-Control": "no-store",
      });
      // Not a real workbook: only the ZIP signature the download test checks.
      response.end(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
      return;
    }
    if (!/^\d+$/.test(idText) || rest.length)
      return fail(response, 400, "INVALID_ID");
    const found = tournaments.find((t) => t.id === Number(idText));
    if (!found) return fail(response, 404, "TOURNAMENT_NOT_FOUND");
    if (isEdit) {
      // Like the live API: only the fields sent change, and each one sent must be valid.
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return fail(response, 400, "INVALID_INPUT");
      }
      const fields = [];
      for (const key of ["name", "venue"]) {
        const value = input?.[key];
        if (value == null) continue;
        if (typeof value !== "string" || value.trim() === "")
          fields.push({
            field: key,
            message: `Tournament ${key} must not be blank`,
          });
        else if (value.length > 255)
          fields.push({
            field: key,
            message: `Tournament ${key} must be at most 255 characters`,
          });
      }
      const startMs =
        input?.startTimestamp == null || input.startTimestamp === ""
          ? undefined
          : parseStart(input.startTimestamp);
      if (input?.startTimestamp && startMs === undefined)
        fields.push({
          field: "startTimestamp",
          message:
            "startTimestamp must be a valid ISO-8601 date-time with an explicit offset, e.g. 2026-09-12T10:00:00-05:00 or 2026-09-12T15:00:00Z",
        });
      if (fields.length)
        return json(response, 400, {
          code: "INVALID_INPUT",
          message: "One or more tournament fields are invalid",
          fields,
        });
      if (failNextTournamentSave) {
        failNextTournamentSave = false;
        return fail(response, 500, "TOURNAMENT_SAVE_FAILED");
      }
      if (typeof input?.name === "string") found.name = input.name.trim();
      if (typeof input?.venue === "string") found.venue = input.venue.trim();
      if (startMs !== undefined) found.startMs = startMs;
      return json(response, 200, publicTournament(found));
    }
    if (isClose) {
      found.status = "CLOSED";
      return json(response, 200, publicTournament(found));
    }
    if (isActivate) {
      if (found.status === "ACTIVE")
        return json(response, 200, publicTournament(found));
      if (found.status === "CLOSED")
        return fail(response, 409, "TOURNAMENT_CLOSED");
      if (tournaments.some((t) => t.status === "ACTIVE"))
        return fail(response, 409, "ACTIVE_TOURNAMENT_EXISTS");
      found.status = "ACTIVE";
      return json(response, 200, publicTournament(found));
    }
    if (collection === "events") return json(response, 200, []);
    if (collection !== undefined) return fail(response, 400, "INVALID_ID");
    return json(response, 200, publicTournament(found));
  }

  fail(response, 403, "FORBIDDEN");
}).listen(PORT, "127.0.0.1");
