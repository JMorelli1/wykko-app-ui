"use client";

import type { SessionRecoveryProps } from "../Session.types";
import SessionFeedback from "./SessionFeedback";

const SessionRecovery = ({ forbidden = false }: SessionRecoveryProps) => {
  return (
    <SessionFeedback
      notice={{
        title: forbidden ? "Access denied." : "Unable to check your session.",
        message: forbidden
          ? "Your account cannot access this page. Contact your tournament administrator."
          : "The sign-in service is temporarily unavailable. Check your connection and try again.",
      }}
      onRetry={() => window.location.reload()}
    />
  );
}

export default SessionRecovery;