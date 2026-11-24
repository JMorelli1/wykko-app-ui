import { z } from "zod";
import { createApiClient } from "@/lib/api/client";

const eventSchema = z.object({
  eventId: z.number().int(),
  tournamentId: z.number().int(),
  name: z.string(),
  judgeCount: z.number().int().positive(),
  entryCount: z.number().int().nonnegative().optional(),
  status: z.enum(["SETUP", "IN_PROGRESS", "FINISHED"]),
});

const eventListSchema = z.array(eventSchema);
export type SavedEvent = z.infer<typeof eventSchema>;

export function createEventClient(tournamentId: number) {
  const api = createApiClient();
  const base =
    `/api/tournaments/${encodeURIComponent(tournamentId)}/events` as const;
  const item = (eventId: number) => `${base}/${eventId}` as const;

  return {
    list: () => api.request(base, eventListSchema),
    get: (eventId: number) => api.request(item(eventId), eventSchema),
    create: (name: string, judgeCount: number) =>
      api.request(base, eventSchema, {
        method: "POST",
        json: { name, judgeCount },
      }),
    update: (eventId: number, name: string, judgeCount: number) =>
      api.request(item(eventId), eventSchema, {
        method: "PATCH",
        json: { name, judgeCount },
      }),
    remove: (eventId: number) => api.empty(item(eventId), { method: "DELETE" }),
  };
}
