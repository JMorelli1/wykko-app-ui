import { z } from "zod";

export const competitorSchema = z.object({
  registrationId: z.number().int().positive(),
  tournamentId: z.number().int().positive(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string().nullable(),
});
export const rosterSchema = z.array(competitorSchema);
export const tournamentSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
});
export const tournamentsSchema = z.array(tournamentSchema);
export type Competitor = z.infer<typeof competitorSchema>;
export type Tournament = z.infer<typeof tournamentSchema>;
export type CompetitorInput = Pick<Competitor, "firstName" | "lastName">;
export type FieldErrors = Partial<Record<keyof CompetitorInput, string>>;

export function validateCompetitor(input: CompetitorInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.firstName.trim()) errors.firstName = "First name is required.";
  else if (input.firstName.trim().length > 100)
    errors.firstName = "Use 100 characters or fewer.";
  if (!input.lastName.trim()) errors.lastName = "Last name is required.";
  else if (input.lastName.trim().length > 100)
    errors.lastName = "Use 100 characters or fewer.";
  return errors;
}
