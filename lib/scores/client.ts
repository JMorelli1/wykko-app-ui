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

export type SavedScore = z.infer<typeof scoreSchema>;

export function createScoreClient(
  tournamentId: number,
  eventId: number,
) {
  const api = createApiClient();

  const base =
    `/api/tournaments/${encodeURIComponent(tournamentId)}/events/${encodeURIComponent(eventId)}/scores` as const;

  return {
    list: () =>
      api.request(
        base,
        scoreListSchema.refine((scores) =>
          scores.every((score) => score.eventId === eventId),
        ),
      ),

    save: (
      entryId: number,
      judgeChairNumber: number,
      score: number,
    ) =>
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