import { ApiError } from "@/lib/api/errors";

export function eventNotice(error: unknown, title: string, resource = "Event") {
  if (error instanceof ApiError) {
    if (error.code === "TOURNAMENT_NOT_FOUND") title = "Tournament not found.";
    else if (error.status === 404 || error.code === "INVALID_ID")
      title = `${resource} not found.`;
  }
  const detail = error instanceof ApiError ? error.serverMessage : undefined;
  return { title, message: detail || "Please try again." };
}
