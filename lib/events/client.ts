import { z } from "zod";
import { createAuthClient } from "@/lib/auth/client";
import { AuthError } from "@/lib/auth/errors";
import { parseOrThrow } from "@/lib/auth/types";
import { TournamentError } from "@/lib/tournaments/errors";
import { tournamentErrorResponseSchema } from "@/lib/tournaments/types";

const eventSchema = z.object({
  eventId: z.number().int(),
  tournamentId: z.number().int(),
  name: z.string(),
  status: z.enum(["SETUP", "IN_PROGRESS", "FINISHED"]),
});

const eventListSchema = z.array(eventSchema);
export type SavedEvent = z.infer<typeof eventSchema>;

export class EventApiError extends TournamentError {
  constructor(
    status: number,
    public detail?: z.infer<typeof tournamentErrorResponseSchema>,
  ) {
    super(status === 401 ? "UNAUTHENTICATED" : detail?.code ?? "EVENT_REQUEST_FAILED", status, detail?.fields);
  }
}

export function createEventClient(tournamentId: string) {
  const auth = createAuthClient();
  const base = `/api/tournaments/${encodeURIComponent(tournamentId)}/events`;

  async function request(eventId?: number, method = "GET", input?: { name: string; judgeCount?: number }) {
    const headers = new Headers();
    if (method !== "GET") {
      try {
        const token = await auth.refreshCsrf();
        headers.set(token.headerName, token.token);
      } catch (error) {
        if (error instanceof AuthError) throw new TournamentError(error.code);
        throw error;
      }
    }

    if (input) headers.set("Content-Type", "application/json");
    const response = await fetch(eventId === undefined ? base : `${base}/${eventId}`, {
      method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      body: input ? JSON.stringify(input) : undefined,
    });
    if (method === "DELETE" && response.ok) return;
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsed = tournamentErrorResponseSchema.safeParse(body);
      throw new EventApiError(response.status, parsed.data);
    }
    return body;
  }

  async function saved(value: Promise<unknown>) {
    return parseOrThrow({
      schema: eventSchema,
      value: await value,
      error: new TournamentError("INVALID_RESPONSE"),
    });
  }

  return {
    async list() {
      return parseOrThrow({
        schema: eventListSchema,
        value: await request(),
        error: new TournamentError("INVALID_RESPONSE"),
      });
    },
    get: (eventId: number) => saved(request(eventId)),
    // The create endpoint requires a judge count. Use the backend model’s default.
    create: (name: string) => saved(request(undefined, "POST", { name, judgeCount: 3 })),
    rename: (eventId: number, name: string) => saved(request(eventId, "PATCH", { name })),
    async remove(eventId: number) {
      await request(eventId, "DELETE");
    },
  };
}
