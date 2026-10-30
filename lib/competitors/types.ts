import { z } from "zod";

/** PROVISIONAL contract: verify field names/IDs with the Spring Boot API developer. */
export const competitorSchema = z.object({
  registrationId: z.union([z.string(), z.number()]),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
});
export const rosterSchema = z.array(competitorSchema);
export type Competitor = z.infer<typeof competitorSchema>;
export type CompetitorInput = Pick<Competitor, "firstName" | "lastName" | "email">;

export type FormErrors = Partial<Record<keyof CompetitorInput, string>>;

export function validateCompetitor(input: CompetitorInput): FormErrors {
  const errors: FormErrors = {};
  if (!input.firstName.trim()) errors.firstName = "First name is required.";
  if (!input.lastName.trim()) errors.lastName = "Last name is required.";
  const email = input.email.trim();
  if (!email) errors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = "Enter a valid email address.";
  return errors;
}
