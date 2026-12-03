import { afterEach, expect, test, vi } from "vitest";
import { createCompetitorClient } from "@/lib/competitors/client";

afterEach(() => vi.unstubAllGlobals());

test("concurrent deletes share one CSRF request and send no body", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ token: "masked", headerName: "X-CSRF-TOKEN" }),
    )
    .mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);

  const api = createCompetitorClient();
  await Promise.all([api.remove(3, 9), api.remove(3, 10)]);

  expect(fetch.mock.calls.map(([path]) => path)).toEqual([
    "/api/auth/csrf",
    "/api/tournaments/3/competitors/9",
    "/api/tournaments/3/competitors/10",
  ]);
  for (const [, options] of fetch.mock.calls.slice(1)) {
    expect(options).toMatchObject({
      method: "DELETE",
      headers: { "X-CSRF-TOKEN": "masked" },
      body: undefined,
    });
  }
});

test("times out body reads and reports a connection failure", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (_path, options: RequestInit) => {
      expect(options.signal).toBeInstanceOf(AbortSignal);
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new DOMException("Timed out", "TimeoutError"));
          },
        }),
      );
    }),
  );

  await expect(createCompetitorClient().list(3)).rejects.toMatchObject({
    code: "CONNECTION_ERROR",
    status: 0,
  });
});

test("keeps valid field issues when an error contains malformed entries", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValueOnce(
      Response.json(
        {
          code: "INVALID_INPUT",
          message: "Check the form.",
          fields: [
            null,
            { field: "firstName", message: "Required" },
            { field: "lastName" },
          ],
        },
        { status: 400 },
      ),
    ),
  );

  await expect(createCompetitorClient().list(3)).rejects.toMatchObject({
    code: "INVALID_INPUT",
    status: 400,
    message: "Check the form.",
    fields: [{ field: "firstName", message: "Required" }],
  });
});
