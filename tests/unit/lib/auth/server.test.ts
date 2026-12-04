// @vitest-environment node
import { readProtectedSession, readSession } from "@/lib/auth/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  connection: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
beforeEach(() => {
  mocks.headers.mockReset();
  mocks.connection.mockReset().mockResolvedValue(undefined);
  mocks.redirect.mockReset().mockImplementation(() => {
    throw new Error("Redirect to login");
  });
  vi.stubEnv("API_BASE_URL", "http://localhost:8000");
  vi.stubEnv("SESSION_COOKIE_NAME", "SESSION");
});

test("redirects anonymous protected requests to login", async () => {
  mocks.headers.mockResolvedValue(new Headers());
  await expect(readProtectedSession()).rejects.toThrow("Redirect to login");
  expect(mocks.redirect).toHaveBeenCalledWith("/login");
});

test.each([403, 503])(
  "does not redirect a protected HTTP %s failure",
  async (status) => {
    mocks.headers.mockResolvedValue(new Headers({ cookie: "SESSION=session" }));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status })),
    );
    await expect(readProtectedSession()).resolves.toEqual({
      status: status === 403 ? "forbidden" : "unavailable",
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  },
);

test("waits for a real request before reading headers or checking the session", async () => {
  let connect!: () => void;
  mocks.connection.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      connect = resolve;
    }),
  );
  mocks.headers.mockResolvedValue(new Headers());
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);

  const session = readSession();
  await Promise.resolve();
  expect(mocks.headers).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();

  connect();
  await expect(session).resolves.toEqual({ status: "anonymous" });
  expect(mocks.headers).toHaveBeenCalledTimes(1);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("restores a demo account with a nullable last name", async () => {
  const account = {
    id: 1,
    firstName: null,
    lastName: null,
    email: "admin@wykko.example",
    accountRole: "admin",
    permissions: [],
    expiresAt: "2030-01-01T08:00:00Z",
  };
  mocks.headers.mockResolvedValue(
    new Headers({
      cookie: "SESSION=session; unrelated=secret",
      Authorization: "Bearer unrelated-token",
    }),
  );
  const fetch = vi.fn().mockResolvedValue(Response.json(account));
  vi.stubGlobal("fetch", fetch);
  await expect(readSession()).resolves.toEqual({
    status: "authenticated",
    account,
  });
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe("http://localhost:8000/auth/me");
  expect(options).toMatchObject({
    method: "GET",
    cache: "no-store",
    redirect: "manual",
  });
  expect(Object.fromEntries(options.headers)).toEqual({
    accept: "application/json",
    cookie: "SESSION=session",
  });
});

test("does not contact the backend without a session cookie", async () => {
  mocks.headers.mockResolvedValue(new Headers());
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(readSession()).resolves.toEqual({ status: "anonymous" });
  expect(fetch).not.toHaveBeenCalled();
});

test("treats a malformed successful account response as unavailable", async () => {
  mocks.headers.mockResolvedValue(new Headers({ cookie: "SESSION=session" }));
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ accountRole: "admin" })),
  );
  await expect(readSession()).resolves.toEqual({ status: "unavailable" });
});

test.each([
  [401, "anonymous"],
  [403, "forbidden"],
  [503, "unavailable"],
])(
  "distinguishes HTTP %s from other session outcomes",
  async (status, expected) => {
    mocks.headers.mockResolvedValue(new Headers({ cookie: "SESSION=session" }));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: Number(status) })),
    );
    await expect(readSession()).resolves.toEqual({ status: expected });
  },
);
