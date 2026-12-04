import { ApiError } from "@/lib/api/errors";
import {
  isNotFound,
  redirectIfSignedOut,
  tournamentNotice,
} from "@/lib/tournaments/errors";
import { stubLocationReplace } from "@/tests/helpers";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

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
  ["CONNECTION_ERROR", "save", "We couldn’t confirm the tournament was saved."],
  ["TOURNAMENT_EVENTS_NOT_POSTED", "close", "Cannot close tournament yet."],
  ["TOURNAMENT_CLOSED", "close", "This tournament is closed."],
  ["CONNECTION_ERROR", "close", "Unable to close tournament."],
  [
    "ACTIVE_TOURNAMENT_EXISTS",
    "activate",
    "Another tournament is already active.",
  ],
  ["CONNECTION_ERROR", "activate", "Unable to activate tournament."],
  ["TOURNAMENT_NOT_CLOSED", "export", "Results aren’t ready to export."],
  ["CONNECTION_ERROR", "export", "Unable to export results."],
] as const)("%s while trying to %s says %s", (code, action, title) => {
  expect(tournamentNotice(new ApiError(code), action).title).toBe(title);
});

test("an unknown failure is treated as a connection problem", () => {
  expect(tournamentNotice(new Error("boom"), "list").title).toBe(
    "Unable to load tournaments.",
  );
});

test("a failed save never claims success and tells the person to check the list", () => {
  const notice = tournamentNotice(new ApiError("CONNECTION_ERROR"), "save");
  expect(notice.tone).not.toBe("success");
  expect(notice.message).toContain("Check the tournament list");
});

test("not-found covers an unknown and a malformed id only", () => {
  expect(isNotFound(new ApiError("TOURNAMENT_NOT_FOUND", 404))).toBe(true);
  expect(isNotFound(new ApiError("INVALID_ID", 400))).toBe(true);
  expect(isNotFound(new ApiError("CONNECTION_ERROR"))).toBe(false);
  expect(isNotFound(new Error("x"))).toBe(false);
});

test("an ended session sends the browser to sign in; other errors do not", () => {
  const replace = stubLocationReplace();
  expect(redirectIfSignedOut(new ApiError("FORBIDDEN", 403))).toBe(false);
  expect(replace).not.toHaveBeenCalled();
  expect(redirectIfSignedOut(new ApiError("UNAUTHENTICATED", 401))).toBe(true);
  expect(replace).toHaveBeenCalledExactlyOnceWith("/login?reason=expired");
});
