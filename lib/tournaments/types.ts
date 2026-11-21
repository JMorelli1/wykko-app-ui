import { z } from "zod";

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
});

export const tournamentListSchema = z.array(tournamentSchema);

export const ringSchema = z.object({
  ringId: z.number().int().positive(),
  tournamentId: z.number().int().positive(),
  name: z.string(),
  location: z.string().nullable(),
});

export const ringListSchema = z.array(ringSchema);

export const fieldIssueSchema = z.object({
  field: z.string(),
  message: z.string(),
});

/** Shape of every API error: { code, message } plus { fields } for validation errors. */
export const tournamentErrorResponseSchema = z.object({
  code: z.string(),
  message: z.string().optional(),
  fields: z.array(fieldIssueSchema).optional(),
});

export type Tournament = z.infer<typeof tournamentSchema>;
export type Ring = z.infer<typeof ringSchema>;
export type RingInput = { name: string; location?: string };
export type FieldIssue = z.infer<typeof fieldIssueSchema>;

/** The agreed create request. startTimestamp is ISO-8601 WITH an offset, e.g. 2026-09-12T10:00:00-05:00. */
export interface CreateTournamentRequest {
  name: string;
  venue: string;
  startTimestamp: string;
}
