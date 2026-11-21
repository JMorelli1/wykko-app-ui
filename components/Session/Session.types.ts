import type { AuthNotice } from "@/lib/auth/errors";
import type { AccountRole, CurrentAccount } from "@/lib/auth/types";
import type { ReactNode } from "react";

export type SessionStatus = "ready" | "checking" | "unavailable" | "forbidden";
export type SessionRecoveryReason = "unavailable" | "forbidden";

export interface SessionProviderProps {
  initialAccount: CurrentAccount;
  children: ReactNode;
}

export interface SessionContextValue {
  account: CurrentAccount;
  status: SessionStatus;
  retry: () => Promise<void>;
  busy: boolean; // Sign-out is in progress.
  notice?: AuthNotice;
  logout: () => Promise<void>;
}

export interface SessionBoundaryProps {
  requiredRole: AccountRole;
  children: ReactNode;
}

export interface SessionRecoveryProps {
  reason: SessionRecoveryReason;
  onRetry?: () => void;
  showMenu?: boolean;
}
