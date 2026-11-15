import { csrfTokenSchema } from "@/lib/auth/types";
import {
  competitorSchema,
  rosterSchema,
  tournamentsSchema,
  type CompetitorInput,
} from "./types";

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
const collection = (tournamentId: number) =>
  `/api/tournaments/${tournamentId}/competitors`;
const item = (tournamentId: number, registrationId: number) =>
  `${collection(tournamentId)}/${registrationId}`;

async function request(
  path: string,
  method = "GET",
  input?: CompetitorInput,
): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (input) headers["Content-Type"] = "application/json";
  try {
    if (method !== "GET") {
      const csrfResponse = await fetch("/api/auth/csrf", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!csrfResponse.ok)
        throw new CompetitorApiError(
          csrfResponse.status,
          "CSRF_ERROR",
          "Unable to prepare your request.",
        );
      const parsed = csrfTokenSchema.safeParse(await csrfResponse.json());
      if (!parsed.success)
        throw new CompetitorApiError(
          0,
          "INVALID_CSRF",
          "The security token response was invalid.",
        );
      headers[parsed.data.headerName] = parsed.data.token;
    }
    const response = await fetch(path, {
      method,
      headers,
      body: input ? JSON.stringify(input) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.status === 204) return undefined;
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error =
        data && typeof data === "object"
          ? (data as Record<string, unknown>)
          : {};
      const fields: Record<string, string> = {};
      // The API's ValidationApiError uses fields: [{field, message}].
      if (Array.isArray(error.fields)) {
        for (const candidate of error.fields) {
          if (
            candidate &&
            typeof candidate.field === "string" &&
            typeof candidate.message === "string"
          )
            fields[candidate.field] = candidate.message;
        }
      }
      throw new CompetitorApiError(
        response.status,
        typeof error.code === "string" ? error.code : "REQUEST_FAILED",
        typeof error.message === "string"
          ? error.message
          : `Request failed (${response.status}).`,
        fields,
      );
    }
    return data;
  } catch (error) {
    if (error instanceof CompetitorApiError) throw error;
    throw new CompetitorApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the service. Check the API and try again.",
    );
  }
}
function competitor(data: unknown) {
  const result = competitorSchema.safeParse(data);
  if (!result.success)
    throw new CompetitorApiError(
      0,
      "INVALID_RESPONSE",
      "The API returned invalid competitor details.",
    );
  return result.data;
}
export const competitorApi = {
  async tournaments() {
    const parsed = tournamentsSchema.safeParse(
      await request("/api/tournaments"),
    );
    if (!parsed.success)
      throw new CompetitorApiError(
        0,
        "INVALID_RESPONSE",
        "Unable to read tournament list.",
      );
    return parsed.data;
  },
  async list(tid: number) {
    const parsed = rosterSchema.safeParse(await request(collection(tid)));
    if (!parsed.success)
      throw new CompetitorApiError(
        0,
        "INVALID_RESPONSE",
        "The API returned an invalid roster.",
      );
    return parsed.data;
  },
  async get(tid: number, id: number) {
    return competitor(await request(item(tid, id)));
  },
  async create(tid: number, input: CompetitorInput) {
    return competitor(await request(collection(tid), "POST", input));
  },
  async update(tid: number, id: number, input: CompetitorInput) {
    return competitor(await request(item(tid, id), "PATCH", input));
  },
  async remove(tid: number, id: number) {
    await request(item(tid, id), "DELETE");
  },
};
