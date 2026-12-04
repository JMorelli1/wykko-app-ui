"use client";

import { QueryBoundary } from "@/components/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import { TournamentScope } from "../../_components/TournamentScope";
import { RingsHeader, RingsPage } from "./RingsPage";

export function RingsWorkspace() {
  const fallbackHeader = <RingsHeader />;
  return (
    <TournamentScope
      fallbackHeader={fallbackHeader}
      empty={
        <Alert
          tone="empty"
          message="No tournaments yet."
          action={
            <>
              <Link href="/overview">Create a tournament</Link> before adding
              rings.
            </>
          }
        />
      }
    >
      {(id) => (
        <QueryBoundary fallbackHeader={fallbackHeader} loading="Loading rings…">
          <RingsPage tournamentId={id} />
        </QueryBoundary>
      )}
    </TournamentScope>
  );
}
