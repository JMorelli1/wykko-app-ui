import { AuthError } from "@/lib/auth/errors";
import { createAuthClient } from "@/lib/auth/client";
import { parseOrThrow, type CsrfToken } from "@/lib/auth/types";
import { z } from "zod";
import { TournamentError } from "./errors";
import {
  ringListSchema,
  ringSchema,
  tournamentErrorResponseSchema,
  tournamentListSchema,
  tournamentSchema,
  type CreateTournamentRequest,
  type RingInput,
} from "./types";

const eventListSchema = z.array(z.object({ eventId: z.number().int() }));

/** Call a same-origin tournament route, parse its JSON, and convert failures to TournamentError. */
async function request(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`/api/tournaments${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new TournamentError("CONNECTION_ERROR");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = tournamentErrorResponseSchema.safeParse(body);
    throw new TournamentError(
      parsed.success ? parsed.data.code : "CONNECTION_ERROR",
      response.status,
      parsed.success ? (parsed.data.fields ?? []) : [],
    );
  }
  return body;
}

/** Create tournament methods. The in-memory CSRF token is kept separately for each client instance. */
export function createTournamentClient() {
  const auth = createAuthClient();
  let csrf: CsrfToken | undefined;

  async function csrfToken(): Promise<CsrfToken> {
    if (csrf) return csrf;
    try {
      csrf = await auth.refreshCsrf();
      return csrf;
    } catch (error) {
      throw new TournamentError(
        error instanceof AuthError && error.code === "CONNECTION_ERROR"
          ? "CONNECTION_ERROR"
          : "CSRF_REFRESH_FAILED",
      );
    }
  }

  /** On a CSRF rejection, refresh for the user's next attempt without resending the write. */
  async function write(
    path: string,
    method: "POST" | "PATCH",
    input: CreateTournamentRequest | RingInput,
  ) {
    const token = await csrfToken();
    try {
      return await request(path, {
        method,
        headers: {
          "Content-Type": "application/json",
          [token.headerName]: token.token,
        },
        body: JSON.stringify(input),
      });
    } catch (error) {
      if (error instanceof TournamentError && error.code === "INVALID_CSRF") {
        csrf = undefined;
        try {
          await csrfToken();
        } catch {
          throw new TournamentError("CSRF_REFRESH_FAILED");
        }
      }
      if (
        error instanceof TournamentError &&
        error.code === "UNAUTHENTICATED"
      ) {
        csrf = undefined;
      }
      throw error;
    }
  }

  async function saveRing(id: number, input: RingInput, ringId?: number) {
    const editing = ringId !== undefined;
    return parseOrThrow({
      schema: ringSchema.refine(
        (ring) =>
          ring.tournamentId === id && (!editing || ring.ringId === ringId),
      ),
      value: await write(
        editing ? `/${id}/rings/${ringId}` : `/${id}/rings`,
        editing ? "PATCH" : "POST",
        input,
      ),
      error: new TournamentError("INVALID_RESPONSE"),
    });
  }

  return {
    /** All saved tournaments, latest start first. */
    async list() {
      return parseOrThrow({
        schema: tournamentListSchema,
        value: await request(""),
        error: new TournamentError("INVALID_RESPONSE"),
      });
    },

    /** One saved tournament by id. */
    async get(id: string | number) {
      return parseOrThrow({
        schema: tournamentSchema,
        value: await request(`/${encodeURIComponent(String(id))}`),
        error: new TournamentError("INVALID_RESPONSE"),
      });
    },

    async listEvents(id: number) {
      return parseOrThrow({
        schema: eventListSchema,
        value: await request(`/${id}/events`),
        error: new TournamentError("INVALID_RESPONSE"),
      });
    },

    async listRings(id: number) {
      return parseOrThrow({
        schema: ringListSchema.refine((rings) =>
          rings.every((ring) => ring.tournamentId === id),
        ),
        value: await request(`/${id}/rings`),
        error: new TournamentError("INVALID_RESPONSE"),
      });
    },

    saveRing,

    async create(input: CreateTournamentRequest) {
      return parseOrThrow({
        schema: tournamentSchema,
        value: await write("", "POST", input),
        error: new TournamentError("INVALID_RESPONSE"),
      });
    },
  };
}
