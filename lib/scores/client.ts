import { z } from "zod";
import { createApiClient } from "@/lib/api/client";

const scoreSchema = z.object({
  eventId: z.number().int().positive(),
  eventEntryId: z.number().int().positive(),
  registrationId: z.number().int().positive(),
  judgeChairNumber: z.number().int().positive(),
  score: z.number().min(0).max(10),
});

const scoreListSchema = z.array(scoreSchema);

const resultsSchema = z.object({
  eventId: z.number().int().positive(),
  judgeCount: z.number().int().positive(),
  standings: z
    .array(
      z.object({
        eventEntryId: z.number().int().positive(),
        registrationId: z.number().int().positive(),
        firstName: z.string(),
        lastName: z.string(),
        placementTotal: z.number().int(),
        average: z.number(),
        place: z.number().int().positive().nullable(),
      }),
    )
    .min(1),
});

export type EventResults = z.infer<typeof resultsSchema>;
export type SavedScore = z.infer<typeof scoreSchema>;

export function createScoreClient(tournamentId: number, eventId: number) {
  const api = createApiClient();

  const base =
    `/api/tournaments/${encodeURIComponent(tournamentId)}/events/${encodeURIComponent(eventId)}/scores` as const;

  const scopedResults = resultsSchema.refine(
    (results) => results.eventId === eventId,
  );

  return {
    calculate: () =>
      api.request(`${base}/calculate`, scopedResults, { method: "POST" }),
    post: () => api.empty(`${base}/post`, { method: "POST" }),
    unpost: () => api.empty(`${base}/unpost`, { method: "POST" }),
    published: () => api.request(`${base}/published`, scopedResults),
    list: () =>
      api.request(
        base,
        scoreListSchema.refine((scores) =>
          scores.every((score) => score.eventId === eventId),
        ),
      ),

    save: (entryId: number, judgeChairNumber: number, score: number) =>
      api.request(
        base,
        scoreSchema.refine(
          (saved) =>
            saved.eventId === eventId &&
            saved.eventEntryId === entryId &&
            saved.judgeChairNumber === judgeChairNumber,
        ),
        {
          method: "PUT",
          json: {
            entryId,
            judgeChairNumber,
            score,
          },
        },
      ),
  };
}
