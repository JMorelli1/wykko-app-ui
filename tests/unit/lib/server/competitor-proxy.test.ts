// @vitest-environment node
import { readSession } from "@/lib/auth/server";
import { proxyCompetitorApi } from "@/lib/server/competitor-proxy";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ readSession: vi.fn() }));

const session = vi.mocked(readSession);
const admin = {
  id: 1,
  firstName: null,
  lastName: null,
  email: "admin@example.com",
  accountRole: "admin",
  permissions: [],
  expiresAt: "2030-01-01T00:00:00Z",
} as const;

function request() {
  return new Request("http://localhost/api/tournaments/3/competitors/9", {
    method: "DELETE",
    headers: {
      cookie: "SESSION=saved; unrelated=ignored",
      "X-CSRF-TOKEN": "token",
    },
  });
}

beforeEach(() => {
  vi.stubEnv("API_BASE_URL", "http://localhost:8000");
  vi.stubEnv("SESSION_COOKIE_NAME", "SESSION");
  session.mockResolvedValue({
    status: "authenticated",
    account: { ...admin, permissions: [] },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test.each([
  ["anonymous", 401],
  ["scorekeeper", 403],
  ["unavailable", 503],
] as const)("blocks %s sessions before forwarding", async (role, status) => {
  session.mockResolvedValue(
    role === "scorekeeper"
      ? {
          status: "authenticated",
          account: { ...admin, permissions: [], accountRole: role },
        }
      : { status: role },
  );
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await proxyCompetitorApi(request(), ["3", "9"])).status).toBe(status);
  expect(fetch).not.toHaveBeenCalled();
});

test("rejects invalid IDs before forwarding", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await proxyCompetitorApi(request(), ["3", "0"])).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

test("forwards authorized requests and relays separate cookies on an empty response", async () => {
  const cookies = [
    "SESSION=rotated; Path=/",
    "other=value; Expires=Wed, 21 Oct 2030 07:28:00 GMT",
  ];
  const headers = new Headers();
  cookies.forEach((cookie) => headers.append("Set-Cookie", cookie));
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response(null, { status: 204, headers }));
  vi.stubGlobal("fetch", fetch);

  const response = await proxyCompetitorApi(request(), ["3", "9"]);
  const [url, options] = fetch.mock.calls[0];
  expect(url.toString()).toBe(
    "http://localhost:8000/tournaments/3/competitors/9",
  );
  expect(options.method).toBe("DELETE");
  expect(options.headers.get("cookie")).toBe("SESSION=saved");
  expect(options.headers.get("x-csrf-token")).toBe("token");
  expect(response.status).toBe(204);
  expect(response.headers.getSetCookie()).toEqual(cookies);
  expect(await response.text()).toBe("");
});

test("returns the competitor service message after an upstream failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const response = await proxyCompetitorApi(request(), ["3", "9"]);
  expect(response.status).toBe(504);
  expect(await response.json()).toEqual({
    code: "API_UNAVAILABLE",
    message: "The API is unavailable.",
  });
});
