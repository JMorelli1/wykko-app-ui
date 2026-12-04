"use client";

import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { useSession } from "@/components/Session";
import { TournamentList } from "@/components/TournamentList";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { assignedTournamentsOptions } from "@/lib/tournaments/assigned";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

/** Lets a scorekeeper open another tournament they are assigned to. */
export function SwitchTournamentDialog({
  onClose,
  finalFocus,
}: DialogControls) {
  const { account } = useSession();
  const assignments = useQuery(assignedTournamentsOptions(account.id));

  useEffect(() => {
    redirectIfSignedOut(assignments.error);
  }, [assignments.error]);

  let body;
  if (assignments.isPending) {
    body = <Alert tone="loading" message="Loading tournaments…" />;
  } else if (assignments.isError) {
    body = (
      <Alert
        title="Unable to load assignments."
        action={
          <Button
            variant="outline"
            size="sm"
            disabled={assignments.isFetching}
            onClick={() => void assignments.refetch()}
          >
            {assignments.isFetching ? "Retrying…" : "Retry"}
          </Button>
        }
      />
    );
  } else if (assignments.data.length === 0) {
    body = <Alert tone="empty" message="No events are assigned to you yet." />;
  } else {
    body = (
      <TournamentList
        tournaments={assignments.data}
        href={({ tournamentId }) => `/myevents?tournamentId=${tournamentId}`}
        onNavigate={onClose}
      />
    );
  }

  return (
    <ConfiguredDialog
      config={{
        title: "Switch tournament",
        description: "Open another tournament you are assigned to.",
        body,
        actions: [
          {
            id: "close",
            kind: "button",
            label: "Close",
            variant: "outline",
            onClick: onClose,
          },
        ],
        onClose,
        finalFocus,
      }}
    />
  );
}
