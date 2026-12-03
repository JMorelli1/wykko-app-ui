import { createApiClient } from "@/lib/api/client";
import { z } from "zod";

const accountSchema = z.object({
  id: z.number().int().positive(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  email: z.string(),
  accountRole: z.literal("scorekeeper"),
});

export type Scorekeeper = z.infer<typeof accountSchema>;
export type Profile = { firstName: string; lastName: string; email: string };

const collection = "/api/scorekeepers";
const accountPath = (id: number) => `${collection}/${id}` as const;

export const scorekeeperKeys = {
  list: ["scorekeepers"] as const,
  detail: (id: number) => ["scorekeepers", id] as const,
};

export function createScorekeeperClient() {
  const api = createApiClient();

  return {
    list: () => api.request(collection, z.array(accountSchema)),
    get: (id: number) => api.request(accountPath(id), accountSchema),
    create: (profile: Profile, initialPassword: string) =>
      api.request(collection, accountSchema, {
        method: "POST",
        json: { ...profile, initialPassword },
      }),
    edit: (id: number, profile: Partial<Profile>) =>
      api.request(accountPath(id), accountSchema, {
        method: "PATCH",
        json: profile,
      }),
    replacePassword: (id: number, password: string) =>
      api.empty(`${accountPath(id)}/password`, {
        method: "POST",
        json: { password },
      }),
    remove: (id: number) => api.empty(accountPath(id), { method: "DELETE" }),
  };
}

export function scorekeeperName({ firstName, lastName }: Scorekeeper) {
  return [firstName, lastName].filter(Boolean).join(" ");
}
