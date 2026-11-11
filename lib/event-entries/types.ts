import { z } from "zod";

export const eventEntrySchema = z.object({
  eventEntryId: z.union([z.string(), z.number()]),
  eventId: z.union([z.string(), z.number()]),
  registrationId: z.union([z.string(), z.number()]),
  firstName: z.string(),
  lastName: z.string(),
});

export const eventEntryListSchema = z.array(eventEntrySchema);

export type EventEntry = z.infer<typeof eventEntrySchema>;

export type CreateEventEntryInput = {
  registrationId: string | number;
};