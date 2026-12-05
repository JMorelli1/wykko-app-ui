import { z } from "zod";

export const tournamentStatusSchema = z.enum(["SETUP", "ACTIVE", "CLOSED"]);

export const tournamentSchema = z.object({
  tournamentId: z.number().int(),
  name: z.string(),
  venue: z.string(),
  // UTC instant from the API, e.g. "2026-09-12T15:00:00Z".
  startTimestamp: z
    .string()
    .refine(
      (value) => Number.isFinite(Date.parse(value)),
      "Invalid start date and time",
    ),
  status: tournamentStatusSchema.optional(),
});

export const tournamentListSchema = z.array(tournamentSchema);

export const ringSchema = z.object({
  ringId: z.number().int().positive(),
  tournamentId: z.number().int().positive(),
  name: z.string(),
  location: z.string().nullable(),
});

export const ringListSchema = z.array(ringSchema);

export type TournamentStatus = z.infer<typeof tournamentStatusSchema>;
export type Tournament = z.infer<typeof tournamentSchema>;
export type Ring = z.infer<typeof ringSchema>;
export type RingInput = { name: string; location?: string };

export const isTournamentClosed = (
  tournament?: Pick<Tournament, "status"> | null,
) => tournament?.status === "CLOSED";

/** The agreed create request. startTimestamp is ISO-8601 WITH an offset, e.g. 2026-09-12T10:00:00-05:00. */
export interface CreateTournamentRequest {
  name: string;
  venue: string;
  startTimestamp: string;
}

/** Only the fields being changed; the API leaves the others as they are. */
export type PatchTournamentRequest = Partial<CreateTournamentRequest>;
