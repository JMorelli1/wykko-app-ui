import { csrfTokenSchema } from "@/lib/auth/types";
import {
  competitorSchema,
  rosterSchema,
  type CompetitorInput,
} from "./types";

/** All URLs and data shapes below are provisional pending the API contract. */
export class CompetitorApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "CompetitorApiError";
  }
}

const collectionPath = (tournamentId: string) =>
  `/api/tournaments/${encodeURIComponent(tournamentId)}/competitors`;
const itemPath = (tournamentId: string, registrationId: string | number) =>
  `${collectionPath(tournamentId)}/${encodeURIComponent(String(registrationId))}`;

async function send(path: string, method = "GET", payload?: CompetitorInput) {
  const headers: Record<string, string> = {};
  if (payload) headers["Content-Type"] = "application/json";
  try {
    if (method !== "GET") {
      // Reuse the existing same-origin CSRF endpoint; never auto-repeat writes.
      const csrfResponse = await fetch("/api/auth/csrf", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!csrfResponse.ok) throw new CompetitorApiError(csrfResponse.status, "CSRF_ERROR", "Unable to prepare this request. Try again.");
      const token = csrfTokenSchema.safeParse(await csrfResponse.json());
      if (!token.success) throw new CompetitorApiError(0, "INVALID_RESPONSE", "The security token response was invalid.");
      headers[token.data.headerName] = token.data.token;
    }
    const response = await fetch(path, {
      method,
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.status === 204) return undefined;
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = data && typeof data === "object" ? data as Record<string, unknown> : {};
      const fields = error.fieldErrors && typeof error.fieldErrors === "object" && !Array.isArray(error.fieldErrors)
        ? Object.fromEntries(Object.entries(error.fieldErrors).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
        : {};
      throw new CompetitorApiError(
        response.status,
        typeof error.code === "string" ? error.code : "REQUEST_FAILED",
        typeof error.message === "string" ? error.message : `Request failed (${response.status}).`,
        fields,
      );
    }
    return data;
  } catch (error) {
    if (error instanceof CompetitorApiError) throw error;
    throw new CompetitorApiError(0, "NETWORK_ERROR", "Unable to reach the competitor service. Try again.");
  }
}

function parseCompetitor(value: unknown) {
  const parsed = competitorSchema.safeParse(value);
  if (!parsed.success) throw new CompetitorApiError(0, "INVALID_RESPONSE", "The API returned invalid competitor details.");
  return parsed.data;
}

export const competitorApi = {
  async list(tournamentId: string) {
    const parsed = rosterSchema.safeParse(await send(collectionPath(tournamentId)));
    if (!parsed.success) throw new CompetitorApiError(0, "INVALID_RESPONSE", "The API returned an invalid roster.");
    return parsed.data;
  },
  async get(tournamentId: string, registrationId: string | number) {
    return parseCompetitor(await send(itemPath(tournamentId, registrationId)));
  },
  async create(tournamentId: string, input: CompetitorInput) {
    return parseCompetitor(await send(collectionPath(tournamentId), "POST", input));
  },
  async update(tournamentId: string, registrationId: string | number, input: CompetitorInput) {
    return parseCompetitor(await send(itemPath(tournamentId, registrationId), "PATCH", input));
  },
  async remove(tournamentId: string, registrationId: string | number) {
    await send(itemPath(tournamentId, registrationId), "DELETE");
  },
};
