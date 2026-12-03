"use client";

import type { DialogControls } from "@/components/ConfiguredDialog";
import { ConfiguredDialog } from "@/components/ConfiguredDialog";
import { Alert } from "@/components/ui/alert";
import {
    redirectIfSignedOut,
    tournamentNotice,
} from "@/lib/tournaments/errors";
import { useCloseTournament } from "@/lib/tournaments/queries";
import { useRef } from "react";

export function CloseTournamentDialog({
  tournamentId,
  tournamentName,
  onClosed,
  onClose,
  finalFocus,
}: DialogControls & {
  tournamentId: number;
  tournamentName: string;
  onClosed: () => void;
}) {
  const closeMutation = useCloseTournament(tournamentId);
  const submitting = useRef(false);

  async function confirmClose() {
    if (submitting.current || closeMutation.isPending) return;
    submitting.current = true;
    try {
      await closeMutation.mutateAsync();
      onClosed();
    } catch (error) {
      redirectIfSignedOut(error);
    } finally {
      submitting.current = false;
    }
  }

  return (
    <ConfiguredDialog
      config={{
        title: "Close tournament?",
        description: `Closing ${tournamentName} is permanent. Closed tournaments cannot be reopened.`,
        summary:
          "All tournament data and published results will remain viewable, while editing, deletion, setup, scoring, and un-posting will be disabled.",
        feedback: closeMutation.isError ? (
          <Alert {...tournamentNotice(closeMutation.error, "close")} />
        ) : undefined,
        actions: [
          {
            id: "cancel",
            kind: "button",
            label: "Cancel",
            variant: "outline",
            onClick: onClose,
          },
          {
            id: "confirm",
            kind: "button",
            label: "Close tournament",
            pendingLabel: "Closing…",
            variant: "destructive",
            pending: closeMutation.isPending,
            onClick: () => void confirmClose(),
          },
        ],
        busy: closeMutation.isPending,
        onClose,
        finalFocus,
      }}
    />
  );
}
