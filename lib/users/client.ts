import { z } from "zod";
import { createApiClient } from "@/lib/api/client";

const userSchema = z.object({
  id: z.number().int(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  email: z.string(),
  accountRole: z.enum(["admin", "scorekeeper"]),
  permissions: z.array(z.string()),
  createdAt: z.string(),
});

const usersSchema = z.array(userSchema);

export type UserAccount = z.infer<typeof userSchema>;

export function scorekeeperName({ firstName, lastName, email }: UserAccount) {
  return firstName && lastName ? `${firstName} ${lastName}` : email;
}

export function createUserClient() {
  const api = createApiClient();

  return {
    list: () => api.request("/api/users", usersSchema),
    scorekeepers: async () => {
      const users = await api.request("/api/users", usersSchema);
      return users.filter((user) => user.accountRole === "scorekeeper");
    },
  };
}
