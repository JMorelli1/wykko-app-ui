// Test-only contract simulator. Never imported by the application.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const sessions = new Map();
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

createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost:8001");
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
        permissions: accountRole === "admin" ? ["users:read"] : [],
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
  fail(response, 403, "FORBIDDEN");
}).listen(8001, "127.0.0.1");
