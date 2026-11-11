import { csrfTokenSchema } from "@/lib/auth/types";
import {
  eventEntryListSchema,
  eventEntrySchema,
  type CreateEventEntryInput,
} from "./types";

export class EventEntryApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "EventEntryApiError";
  }
}

const collectionPath = (tournamentId: string, eventId: string | number) =>
  `/api/tournaments/${encodeURIComponent(tournamentId)}/events/${encodeURIComponent(
    String(eventId),
  )}/entries`;

async function send(
  path: string,
  method = "GET",
  payload?: CreateEventEntryInput,
) {
  const headers: Record<string, string> = {};

  if (payload) {
    headers["Content-Type"] = "application/json";
  }

  try {
    if (method !== "GET") {
      const csrfResponse = await fetch("/api/auth/csrf", {
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!csrfResponse.ok) {
        throw new EventEntryApiError(
          csrfResponse.status,
          "CSRF_ERROR",
          "Unable to prepare this request. Try again.",
        );
      }

      const token = csrfTokenSchema.safeParse(await csrfResponse.json());

      if (!token.success) {
        throw new EventEntryApiError(
          0,
          "INVALID_RESPONSE",
          "The security token response was invalid.",
        );
      }

      headers[token.data.headerName] = token.data.token;
    }

    const response = await fetch(path, {
      method,
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });

    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const error =
        data && typeof data === "object"
          ? (data as Record<string, unknown>)
          : {};

      throw new EventEntryApiError(
        response.status,
        typeof error.code === "string" ? error.code : "REQUEST_FAILED",
        typeof error.message === "string"
          ? error.message
          : `Request failed (${response.status}).`,
      );
    }

    return data;
  } catch (error) {
    if (error instanceof EventEntryApiError) {
      throw error;
    }

    throw new EventEntryApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the event-entry service. Try again.",
    );
  }
}

export const eventEntryApi = {
  async list(tournamentId: string, eventId: string | number) {
    const parsed = eventEntryListSchema.safeParse(
      await send(collectionPath(tournamentId, eventId)),
    );

    if (!parsed.success) {
      throw new EventEntryApiError(
        0,
        "INVALID_RESPONSE",
        "The API returned an invalid event-entry list.",
      );
    }

    return parsed.data;
  },

  async create(
    tournamentId: string,
    eventId: string | number,
    input: CreateEventEntryInput,
  ) {
    const parsed = eventEntrySchema.safeParse(
      await send(collectionPath(tournamentId, eventId), "POST", input),
    );

    if (!parsed.success) {
      throw new EventEntryApiError(
        0,
        "INVALID_RESPONSE",
        "The API returned invalid event-entry details.",
      );
    }

    return parsed.data;
  },
};