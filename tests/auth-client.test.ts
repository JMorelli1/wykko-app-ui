import { afterEach, describe, expect, test, vi } from "vitest";
import { createAuthClient } from "@/lib/auth/client";

const account = {
  id: "1",
  firstName: "Alex",
  lastName: "Morgan",
  email: "Alex@example.com",
  accountRole: "admin",
  permissions: [],
  expiresAt: "2030-01-01T08:00:00Z",
};
const csrf = (token = "masked-token") =>
  Response.json({ token, headerName: "X-CSRF-TOKEN" });
afterEach(() => vi.unstubAllGlobals());

describe("session API client", () => {
  test("accepts nullable account names for login and session restoration", async () => {
    const demoAccount = {
      ...account,
      id: 1,
      firstName: null,
      lastName: null,
    };
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(csrf())
        .mockResolvedValueOnce(Response.json(demoAccount))
        .mockResolvedValueOnce(csrf("rotated-token"))
        .mockResolvedValueOnce(Response.json(demoAccount)),
    );
    const client = createAuthClient();
    await expect(client.login("admin@wykko.example", "demo")).resolves.toEqual({
      account: demoAccount,
      csrfReady: true,
    });
    await expect(client.me()).resolves.toEqual(demoAccount);
  });

  test("sends exact form values with CSRF, rotates token after login, and uses it for logout", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(Response.json(account))
      .mockResolvedValueOnce(csrf("rotated-token"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const client = createAuthClient();
    await expect(
      client.login("Alex@example.com", " p&ss=word "),
    ).resolves.toEqual({ account, csrfReady: true });
    const [url, options] = fetch.mock.calls[1];
    expect(url).toBe("/api/auth/login");
    expect(options).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "X-CSRF-TOKEN": "masked-token",
        "Content-Type": "application/x-www-form-urlencoded",
      },
    });
    expect(options.body.get("email")).toBe("Alex@example.com");
    expect(options.body.get("password")).toBe(" p&ss=word ");
    await client.logout();
    expect(fetch.mock.calls[3][1].headers["X-CSRF-TOKEN"]).toBe(
      "rotated-token",
    );
  });

  test("refreshes invalid CSRF without automatically repeating the action", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json({ code: "INVALID_CSRF" }, { status: 403 }),
      )
      .mockResolvedValueOnce(csrf("fresh"));
    vi.stubGlobal("fetch", fetch);
    await expect(
      createAuthClient().login("a@example.com", "password"),
    ).rejects.toMatchObject({ code: "INVALID_CSRF" });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/api/auth/csrf",
      "/api/auth/login",
      "/api/auth/csrf",
    ]);
  });

  test("preserves successful login when refreshing the new CSRF token fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(csrf())
        .mockResolvedValueOnce(Response.json(account))
        .mockRejectedValueOnce(new TypeError("offline")),
    );
    await expect(
      createAuthClient().login("Alex@example.com", "password"),
    ).resolves.toEqual({ account, csrfReady: false });
  });

  test("keeps independent token state for independent clients", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(csrf("first"))
      .mockResolvedValueOnce(csrf("second"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const first = createAuthClient();
    const second = createAuthClient();
    await first.refreshCsrf();
    await second.refreshCsrf();
    await first.logout();
    await second.logout();
    expect(fetch.mock.calls[2][1].headers["X-CSRF-TOKEN"]).toBe("first");
    expect(fetch.mock.calls[3][1].headers["X-CSRF-TOKEN"]).toBe("second");
  });

  test("rejects malformed successful account responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ accountRole: "owner" })),
    );
    await expect(createAuthClient().me()).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });

  test.each([
    { accountRole: "owner" },
    { permissions: ["users:read", 1] },
    { expiresAt: "not a date" },
    { firstName: undefined },
    { email: null },
  ])("rejects malformed account fields %j", async (fields) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ ...account, ...fields })),
    );
    await expect(createAuthClient().me()).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });

  test.each([
    null,
    { token: "", headerName: "X-CSRF-TOKEN" },
    { token: "masked-token", headerName: "Authorization" },
    { token: 123, headerName: "X-CSRF-TOKEN" },
    { token: "masked-token" },
  ])(
    "does not submit credentials with an invalid CSRF response %j",
    async (body) => {
      const fetch = vi.fn().mockResolvedValue(Response.json(body));
      vi.stubGlobal("fetch", fetch);
      await expect(
        createAuthClient().login("Alex@example.com", "password"),
      ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][0]).toBe("/api/auth/csrf");
    },
  );

  test.each([null, {}, { code: 401 }, "not an error object"])(
    "handles malformed API errors %j without exposing validation details",
    async (body) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(Response.json(body, { status: 401 })),
      );
      await expect(createAuthClient().me()).rejects.toMatchObject({
        code: "UNAUTHENTICATED",
        status: 401,
      });
    },
  );

  test("preserves the invalid credentials code on a login 401", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(
        Response.json({ code: "INVALID_CREDENTIALS" }, { status: 401 }),
      );
    vi.stubGlobal("fetch", fetch);

    await expect(
      createAuthClient().login("alex@example.com", "incorrect"),
    ).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
      status: 401,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test("accepts extra API fields without coercing or normalizing account values", async () => {
    const response = {
      ...account,
      id: "001",
      email: " Alex@example.com ",
      expiresAt: "2030-01-01T10:00:00+02:00",
      futureField: "ignored",
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(response)));
    await expect(createAuthClient().me()).resolves.toEqual({
      ...account,
      id: response.id,
      email: response.email,
      expiresAt: response.expiresAt,
    });
  });
});
