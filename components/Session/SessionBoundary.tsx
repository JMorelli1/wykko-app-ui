"use client";

import { useSession } from "./Session.provider";
import type { SessionBoundaryProps } from "./Session.types";
import { SessionLoading } from "./SessionLoading";
import { SessionRecovery } from "./SessionRecovery";

export function SessionBoundary({
  requiredRole,
  children,
}: SessionBoundaryProps) {
  const { account, status, retry } = useSession();

  if (status === "checking") {
    return <SessionLoading />;
  }

  if (status === "unavailable") {
    return (
      <SessionRecovery
        reason="unavailable"
        onRetry={() => void retry()}
        showMenu
      />
    );
  }

  if (status === "forbidden" || account.accountRole !== requiredRole) {
    return <SessionRecovery reason="forbidden" showMenu />;
  }

  return children;
}
