"use client";

import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import { QueryBoundary } from "@/components/Query/QueryBoundary";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { RingsHeader, RingsPage } from "./_components/RingsPage";

export default function RingsRoute() {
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
