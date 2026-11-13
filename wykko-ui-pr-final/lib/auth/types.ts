import { z } from "zod";

export const accountRoleSchema = z.enum(["admin", "scorekeeper"]);

export const currentAccountSchema = z.object({
  id: z.union([z.string(), z.number()]),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  email: z.string(),
  accountRole: accountRoleSchema,
  permissions: z.array(z.string()),
  expiresAt: z.string().refine(
    (value) => Number.isFinite(Date.parse(value)),
    "Invalid expiration date",
  ),
});

export const csrfTokenSchema = z.object({
  token: z.string().min(1),
  headerName: z.literal("X-CSRF-TOKEN"),
});

export const authErrorResponseSchema = z.object({
  code: z.string(),
});

export type AccountRole = z.infer<typeof accountRoleSchema>;
export type CurrentAccount = z.infer<typeof currentAccountSchema>;
export type CsrfToken = z.infer<typeof csrfTokenSchema>;


/** Choose the signed-in landing page for the account's role. */
export function landingPath(role: AccountRole) {
  return role === "admin" ? "/admin" : "/scorekeeper";
}

/** Validate unknown data with a Zod schema, throwing the supplied error if validation fails. */
export function parseOrThrow<Schema extends z.ZodType>({
  schema,
  value,
  error,
}: {
  schema: Schema;
  value: unknown;
  error: Error;
}): z.output<Schema> {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw error;
  }

  return result.data;
}
