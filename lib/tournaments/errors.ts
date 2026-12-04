import { ApiError } from "@/lib/api/errors";
import { authNotice, type AuthNotice } from "@/lib/auth/errors";

export type TournamentAction =
  "list" | "open" | "save" | "close" | "activate" | "export";

/** True when the tournament could not be found (unknown id or a malformed one). */
export function isNotFound(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === "TOURNAMENT_NOT_FOUND" || error.code === "INVALID_ID")
  );
}

/** Send the browser to sign-in when the session has ended. Returns true if it did. */
export function redirectIfSignedOut(error: unknown): boolean {
  if (error instanceof ApiError && error.code === "UNAUTHENTICATED") {
    window.location.replace("/login?reason=expired");
    return true;
  }
  return false;
}

/** Map an error to a message for the screen the person is on. */
export function tournamentNotice(
  error: unknown,
  action: TournamentAction,
): AuthNotice {
  const code = error instanceof ApiError ? error.code : "CONNECTION_ERROR";
  switch (code) {
    case "TOURNAMENT_NOT_FOUND":
    case "INVALID_ID":
      return {
        title: "Tournament not found.",
        message:
          "It may have been removed, or the link may be incorrect. Return to the list and try again.",
      };
    case "TOURNAMENT_EVENTS_NOT_POSTED":
      return {
        title: "Cannot close tournament yet.",
        message:
          error instanceof ApiError && error.serverMessage
            ? error.serverMessage
            : "Post the results for every event before closing the tournament.",
      };
    case "ACTIVE_TOURNAMENT_EXISTS":
      return {
        title: "Another tournament is already active.",
        message: "Close the active tournament before activating another one.",
      };
    case "TOURNAMENT_NOT_CLOSED":
      return {
        title: "Results aren’t ready to export.",
        message: "Close the tournament before exporting its results.",
      };
    case "TOURNAMENT_CLOSED":
      return {
        title: "This tournament is closed.",
        message:
          error instanceof ApiError && error.serverMessage
            ? error.serverMessage
            : "Closed tournaments are read-only and cannot be changed or reopened.",
      };
    case "INVALID_INPUT":
      return {
        title: "Check the highlighted fields.",
        message: "Some details couldn’t be accepted. Fix them and try again.",
      };
    case "TOURNAMENT_SAVE_FAILED":
      return {
        title: "The tournament wasn’t saved.",
        message:
          "Something went wrong on the server. Your entries are still here, so you can try again.",
      };
    case "INVALID_RESPONSE":
      return {
        title: "Unexpected response.",
        message:
          "The server returned details we couldn’t read. Please try again or contact your tournament administrator.",
      };
    case "FORBIDDEN":
    case "INVALID_CSRF":
    case "CSRF_REFRESH_FAILED":
    case "UNAUTHENTICATED":
      return authNotice(new ApiError(code));
    default:
      if (action === "close") {
        return {
          title: "Unable to close tournament.",
          message:
            "The tournament remains open. Check your connection and try again.",
        };
      }
      if (action === "activate") {
        return {
          title: "Unable to activate tournament.",
          message:
            "The tournament is still in setup. Check your connection and try again.",
        };
      }
      if (action === "export") {
        return {
          title: "Unable to export results.",
          message:
            "The download didn’t start. Check your connection and try again.",
        };
      }
      if (action === "save") {
        return {
          title: "We couldn’t confirm the tournament was saved.",
          message:
            "Check the tournament list before trying again, in case it went through. Your entries are still here.",
        };
      }
      return {
        title:
          action === "list"
            ? "Unable to load tournaments."
            : "Unable to load this tournament.",
        message: "Check your connection and try again.",
      };
  }
}
