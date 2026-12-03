// @vitest-environment node
import { POST as replacePassword } from "@/app/api/scorekeepers/[id]/password/route";
import * as detail from "@/app/api/scorekeepers/[id]/route";
import * as roster from "@/app/api/scorekeepers/route";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

const profile = {
  firstName: "Alex",
  lastName: "Rivera",
  email: "alex@example.com",
  initialPassword: "test-password",
};
const account = {
  id: 7,
  firstName: "Alex",
  lastName: "Rivera",
  email: profile.email,
  accountRole: "scorekeeper",
};
const params = { params: Promise.resolve({ id: "7" }) };

function request(method: string, suffix: string, body?: object) {
  return new Request("http://localhost/api/scorekeepers" + suffix, {
    method,
    headers: {
      cookie: "SESSION=abc; unrelated=secret",
      "x-csrf-token": "masked",
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
}

const upstream = vi.fn();
beforeEach(() => {
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
  vi.stubEnv("API_BASE_URL", "http://localhost:8000");
  vi.stubEnv("SESSION_COOKIE_NAME", "SESSION");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test.each([
  {
    method: "GET",
    suffix: "?role=admin",
    path: "/users?role=scorekeeper",
    run: roster.GET,
    status: 200,
    response: [account],
  },
  {
    method: "POST",
    suffix: "",
    path: "/users",
    run: roster.POST,
    status: 201,
    response: account,
    body: profile,
    outgoing: { ...profile, accountRole: "SCOREKEEPER" },
  },
  {
    method: "GET",
    suffix: "/7",
    path: "/users/7",
    run: (req: Request) => detail.GET(req, params),
    status: 200,
    response: account,
  },
  {
    method: "PATCH",
    suffix: "/7",
    path: "/users/7",
    run: (req: Request) => detail.PATCH(req, params),
    status: 200,
    response: account,
    body: { email: profile.email },
    outgoing: { email: profile.email },
  },
  {
    method: "POST",
    suffix: "/7/password",
    path: "/users/7/password",
    run: (req: Request) => replacePassword(req, params),
    status: 204,
    body: { password: "new-password" },
    outgoing: { password: "new-password" },
  },
  {
    method: "DELETE",
    suffix: "/7",
    path: "/users/7",
    run: (req: Request) => detail.DELETE(req, params),
    status: 204,
  },
])(
  "relays $method $suffix to $path",
  async ({ method, suffix, path, run, status, response, body, outgoing }) => {
    upstream.mockResolvedValue(
      response
        ? Response.json(response, { status })
        : new Response(null, { status }),
    );
    const result = await run(request(method, suffix, body));
    expect(result.status).toBe(status);
    expect(result.headers.get("cache-control")).toBe("no-store");
    if (response) expect(await result.json()).toEqual(response);
    else expect(result.body).toBeNull();
    expect(upstream).toHaveBeenCalledOnce();
    const [url, init] = upstream.mock.calls[0];
    expect(url.toString()).toBe("http://localhost:8000" + path);
    expect(init.method).toBe(method);
    expect(init.headers.get("cookie")).toBe("SESSION=abc");
    expect(init.headers.get("x-csrf-token")).toBe("masked");
    expect(init.body && JSON.parse(init.body)).toEqual(outgoing);
  },
);

test("rejects a caller-supplied account role before forwarding", async () => {
  const result = await roster.POST(
    request("POST", "", { ...profile, accountRole: "ADMIN" }),
  );
  expect(result.status).toBe(400);
  expect(await result.json()).toMatchObject({ code: "INVALID_INPUT" });
  expect(upstream).not.toHaveBeenCalled();
});

test("rejects nonnumeric scorekeeper IDs", async () => {
  const result = await detail.GET(request("GET", "/invalid"), {
    params: Promise.resolve({ id: "invalid" }),
  });
  expect(result.status).toBe(400);
  expect(await result.json()).toMatchObject({ code: "INVALID_ID" });
  expect(upstream).not.toHaveBeenCalled();
});

test("preserves upstream structured validation errors", async () => {
  const error = {
    code: "EMAIL_EXISTS",
    message: "Already exists",
    fields: [{ field: "email", message: "Already exists" }],
  };
  upstream.mockResolvedValue(Response.json(error, { status: 409 }));
  const result = await roster.POST(request("POST", "", profile));
  expect(result.status).toBe(409);
  expect(await result.json()).toEqual(error);
});
