import { afterEach, describe, expect, test, vi } from "vitest";
import {
  isNotFound,
  redirectIfSignedOut,
  TournamentError,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import { stubLocationReplace } from "./helpers/location";

afterEach(() => vi.unstubAllGlobals());

describe("tournament messages", () => {
  test.each([
    ["TOURNAMENT_NOT_FOUND", "open", "Tournament not found."],
    ["INVALID_ID", "open", "Tournament not found."],
    ["INVALID_INPUT", "save", "Check the highlighted fields."],
    ["TOURNAMENT_SAVE_FAILED", "save", "The tournament wasn’t saved."],
    ["INVALID_RESPONSE", "list", "Unexpected response."],
    ["FORBIDDEN", "list", "Access denied."],
    ["INVALID_CSRF", "save", "Please try again."],
    ["CONNECTION_ERROR", "list", "Unable to load tournaments."],
    ["API_UNAVAILABLE", "open", "Unable to load this tournament."],
    [
      "CONNECTION_ERROR",
      "save",
      "We couldn’t confirm the tournament was saved.",
    ],
  ] as const)("%s while trying to %s says %s", (code, action, title) => {
    expect(tournamentNotice(new TournamentError(code), action).title).toBe(
      title,
    );
  });

  test("an unknown failure is treated as a connection problem", () => {
    expect(tournamentNotice(new Error("boom"), "list").title).toBe(
      "Unable to load tournaments.",
    );
  });

  test("a failed save never claims success and tells the person to check the list", () => {
    const notice = tournamentNotice(
      new TournamentError("CONNECTION_ERROR"),
      "save",
    );
    expect(notice.tone).not.toBe("success");
    expect(notice.message).toContain("Check the tournament list");
  });

  test("not-found covers an unknown and a malformed id only", () => {
    expect(isNotFound(new TournamentError("TOURNAMENT_NOT_FOUND", 404))).toBe(
      true,
    );
    expect(isNotFound(new TournamentError("INVALID_ID", 400))).toBe(true);
    expect(isNotFound(new TournamentError("CONNECTION_ERROR"))).toBe(false);
    expect(isNotFound(new Error("x"))).toBe(false);
  });

  test("an ended session sends the browser to sign in; other errors do not", () => {
    const replace = stubLocationReplace();
    expect(redirectIfSignedOut(new TournamentError("FORBIDDEN", 403))).toBe(
      false,
    );
    expect(replace).not.toHaveBeenCalled();
    expect(
      redirectIfSignedOut(new TournamentError("UNAUTHENTICATED", 401)),
    ).toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/login?reason=expired");
  });
});
