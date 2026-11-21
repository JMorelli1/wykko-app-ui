"use client";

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
        <p>
          No tournaments yet. <Link href="/overview">Create a tournament</Link>{" "}
          before adding rings.
        </p>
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
