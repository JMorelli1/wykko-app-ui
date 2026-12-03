import { createApiClient } from "@/lib/api/client";
import { z } from "zod";
import { ringListSchema, ringSchema } from "../tournaments/types";

const eventSchema = z
  .object({
    eventId: z.number().int(),
    tournamentId: z.number().int(),
    name: z.string(),
    judgeCount: z.number().int().positive(),
    entryCount: z.number().int().nonnegative().optional(),
    ring: ringSchema.nullable(),
    status: z.enum(["SETUP", "IN_PROGRESS", "FINISHED"]),
    resultState: z.enum(["DRAFT", "PUBLISHED", "STALE"]).nullable().optional(),
    scorekeeperId: z.number().int().nullable(),
  })
  .refine(
    (event) =>
      event.ring === null || event.ring.tournamentId === event.tournamentId,
  );

const eventListSchema = z.array(eventSchema);

const entrySchema = z.object({
  eventEntryId: z.number().int().positive(),
  eventId: z.number().int().positive(),
  registrationId: z.number().int().positive(),
  firstName: z.string(),
  lastName: z.string(),
});

export type SavedEvent = z.infer<typeof eventSchema>;
export type EventEntry = z.infer<typeof entrySchema>;

export function createEventClient(tournamentId: number) {
  const api = createApiClient();

  const base =
    `/api/tournaments/${encodeURIComponent(tournamentId)}/events` as const;

  const item = (eventId: number) => `${base}/${eventId}` as const;

  const entries = (eventId: number) => `${item(eventId)}/entries` as const;

  const scopedEvent = eventSchema.refine(
    (event) => event.tournamentId === tournamentId,
  );

  const selectedEvent = (eventId: number) =>
    scopedEvent.refine((event) => event.eventId === eventId);

  return {
    listAvailableRings: (eventId: number) =>
      api.request(
        `${item(eventId)}/available-rings`,
        ringListSchema.refine((rings) =>
          rings.every((ring) => ring.tournamentId === tournamentId),
        ),
      ),
    list: () =>
      api.request(
        base,
        eventListSchema.refine((events) =>
          events.every((event) => event.tournamentId === tournamentId),
        ),
      ),

    get: (eventId: number) =>
      api.request(item(eventId), selectedEvent(eventId)),

    create: (name: string, judgeCount: number) =>
      api.request(base, scopedEvent, {
        method: "POST",
        json: { name, judgeCount },
      }),

    update: (eventId: number, name: string, judgeCount: number) =>
      api.request(item(eventId), selectedEvent(eventId), {
        method: "PATCH",
        json: { name, judgeCount },
      }),

    remove: (eventId: number) =>
      api.empty(item(eventId), {
        method: "DELETE",
      }),

    listEntries: (eventId: number) =>
      api.request(
        entries(eventId),
        z
          .array(entrySchema)
          .refine((rows) => rows.every((entry) => entry.eventId === eventId)),
      ),

    addEntry: (eventId: number, registrationId: number) =>
      api.request(
        entries(eventId),
        entrySchema.refine(
          (entry) =>
            entry.eventId === eventId &&
            entry.registrationId === registrationId,
        ),
        {
          method: "POST",
          json: { registrationId },
        },
      ),

    removeEntry: (eventId: number, eventEntryId: number) =>
      api.empty(`${entries(eventId)}/${eventEntryId}`, {
        method: "DELETE",
      }),

    assignRing: (eventId: number, ringId: number) =>
      api.request(
        `${base}/assignToRing`,
        selectedEvent(eventId).refine((event) => event.ring?.ringId === ringId),
        {
          method: "PATCH",
          json: { eventId, ringId },
        },
      ),
    assignScorekeeper: (eventId: number, scorekeeperId: number | null) =>
      api.request(
        `${base}/assignScorekeeper`,
        selectedEvent(eventId).refine(
          (event) => event.scorekeeperId === scorekeeperId,
        ),
        {
          method: "PATCH",
          json: { eventId, scorekeeperId },
        },
      ),
  };
}
