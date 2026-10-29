"use client"

import { AuthError, authNotice } from "@/lib/auth/errors";
import { useSession } from "./Session.provider";
import type { SessionBoundaryProps } from "./Session.types";
import AccessDenied from "./states/AccessDenied";
import SessionFeedback from "./states/SessionFeedback";
import SessionLoading from "./states/SessionLoading";

const SessionBoundary = ({
  requiredRole,
  children,
}: SessionBoundaryProps) => {
  const { account, status, retry } = useSession();

  if (status === "checking") {
    return <SessionLoading />;
  }

  if (status !== "ready") {
    const errorCode = status === "forbidden" ? "FORBIDDEN" : "CONNECTION_ERROR";
    return (
      <SessionFeedback
        notice={authNotice(new AuthError(errorCode))}
        onRetry={() => void retry()}
      />
    );
  }

  // Recheck the role because it may have changed since the server rendered this page.
  if (account.accountRole !== requiredRole) {
    return <AccessDenied requiredRole={requiredRole} />;
  }

  return children;
}

export default SessionBoundary;