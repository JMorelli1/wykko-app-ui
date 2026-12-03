"use client";

import { PageLayout } from "@/components/PageLayout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type {
    SessionRecoveryProps,
    SessionRecoveryReason,
} from "./Session.types";

const recoveryConfig = {
  unavailable: {
    notice: {
      title: "Unable to check your session.",
      message:
        "The sign-in service is temporarily unavailable. Check your connection and try again.",
    },
    buttonText: "Try again",
    defaultAction: () => window.location.reload(),
  },
  forbidden: {
    notice: {
      title: "Access denied.",
      message:
        "Your account cannot access this area. Contact your tournament administrator if you need access.",
    },
    buttonText: "Return to workspace",
    // "/" redirects to the landing page for the signed-in role.
    defaultAction: () => window.location.replace("/"),
  },
} satisfies Record<
  SessionRecoveryReason,
  {
    notice: {
      title: string;
      message: string;
    };
    buttonText: string;
    defaultAction: () => void;
  }
>;

export function SessionRecovery({
  reason,
  onRetry,
  showMenu = false,
}: SessionRecoveryProps) {
  const recovery = recoveryConfig[reason];

  return (
    <PageLayout showMenu={showMenu}>
      <Alert
        {...recovery.notice}
        action={
          <Button onClick={onRetry ?? recovery.defaultAction}>
            {recovery.buttonText}
          </Button>
        }
      />
    </PageLayout>
  );
}
