import { z } from "zod";

const tournamentFields = z.object({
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

export const tournamentSchema = z.union([
  tournamentFields.extend({ tournamentId: z.number().int() })
    .transform(({ tournamentId, ...fields }) => ({ id: tournamentId, ...fields })),
  tournamentFields.extend({ id: z.number().int() }),
]);

export const tournamentListSchema = z.array(tournamentSchema);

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
export type FieldIssue = z.infer<typeof fieldIssueSchema>;

/** The agreed create request. startTimestamp is ISO-8601 WITH an offset, e.g. 2026-09-12T10:00:00-05:00. */
export interface CreateTournamentRequest {
  name: string;
  venue: string;
  startTimestamp: string;
}