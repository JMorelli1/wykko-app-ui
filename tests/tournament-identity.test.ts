import { expect, test } from "vitest";
import { parseTournamentId, tournamentHref } from "@/lib/tournaments/url";
import { queryRetry } from "@/lib/query/client";
import { CompetitorApiError } from "@/lib/competitors/client";

test.each(["", "other=value"])("missing tournament identity: %s", (query) => {
  expect(parseTournamentId(new URLSearchParams(query))).toEqual({
    status: "missing",
  });
});
test.each(["", "0", "-1", "1.5", "1e3", " 3", "9007199254740992", "wrong"])(
  "rejects explicit invalid identity %s",
  (value) => {
    expect(
      parseTournamentId(new URLSearchParams({ tournamentId: value })),
    ).toEqual({ status: "invalid" });
  },
);
test("accepts a positive safe integer and rejects duplicate parameters", () => {
  expect(parseTournamentId(new URLSearchParams("tournamentId=7"))).toEqual({
    status: "valid",
    id: 7,
  });
  expect(
    parseTournamentId(new URLSearchParams("tournamentId=7&tournamentId=8")),
  ).toEqual({ status: "invalid" });
});
test("workspace URLs preserve repeated query values, destination parameters and fragments", () => {
  expect(
    tournamentHref(
      "/competitors?view=compact#roster",
      new URLSearchParams("filter=a&filter=b&tournamentId=3"),
      7,
    ),
  ).toBe("/competitors?filter=a&filter=b&tournamentId=7&view=compact#roster");
});
test.each([400, 401, 403, 404, 409, 422])(
  "does not retry HTTP %s",
  (status) => {
    expect(
      queryRetry(
        0,
        new CompetitorApiError(status, "REQUEST_FAILED", "Rejected"),
      ),
    ).toBe(false);
  },
);
test("retries transient reads once", () => {
  const error = new CompetitorApiError(0, "NETWORK_ERROR", "Offline");
  expect(queryRetry(0, error)).toBe(true);
  expect(queryRetry(1, error)).toBe(false);
});
