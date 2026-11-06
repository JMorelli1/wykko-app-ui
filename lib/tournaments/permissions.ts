import type { CurrentAccount } from "@/lib/auth/types";

/** Held by administrators only; the API enforces it too. */
export const MANAGE_TOURNAMENTS = "tournaments:manage";

export const canManageTournaments = (account: Pick<CurrentAccount, "permissions">) =>
  account.permissions.includes(MANAGE_TOURNAMENTS);