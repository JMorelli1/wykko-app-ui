import type { CurrentAccount } from "@/lib/auth/types";

export const MANAGE_TOURNAMENTS = "tournaments:manage";
export const VIEW_TOURNAMENTS = "tournaments:read";

export const canManageTournaments = (
  account: Pick<CurrentAccount, "permissions">,
) => account.permissions.includes(MANAGE_TOURNAMENTS);

export const canViewTournaments = (
  account: Pick<CurrentAccount, "permissions">,
) => account.permissions.includes(VIEW_TOURNAMENTS);
