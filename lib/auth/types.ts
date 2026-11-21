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

/** Choose the shared signed-in landing page. */
export function landingPath() {
  return "/overview";
}
