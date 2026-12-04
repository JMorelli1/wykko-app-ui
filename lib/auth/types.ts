import { z } from "zod";

export const accountRoleSchema = z.enum(["admin", "scorekeeper"]);

export const currentAccountSchema = z.object({
  id: z.union([z.string(), z.number()]),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  email: z.string(),
  accountRole: accountRoleSchema,
  permissions: z.array(z.string()),
  expiresAt: z
    .string()
    .refine(
      (value) => Number.isFinite(Date.parse(value)),
      "Invalid expiration date",
    ),
});

export type AccountRole = z.infer<typeof accountRoleSchema>;
export type CurrentAccount = z.infer<typeof currentAccountSchema>;

/** Choose the signed-in landing page for an account role. */
export function landingPath(role: AccountRole) {
  return role === "admin" ? "/overview" : "/myevents";
}
