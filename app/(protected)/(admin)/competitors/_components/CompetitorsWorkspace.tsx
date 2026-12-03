"use client";

import { QueryBoundary, requestMessage } from "@/components/QueryBoundary";
import { TournamentScope } from "../../_components/TournamentScope";
import { CompetitorsHeader } from "./CompetitorsHeader";
import { CompetitorsPage } from "./CompetitorsPage";

export function CompetitorsWorkspace() {
  const fallbackHeader = <CompetitorsHeader />;

  return (
    <TournamentScope fallbackHeader={fallbackHeader}>
      {(id) => (
        <QueryBoundary
          loading="Loading registered competitors…"
          fallbackHeader={fallbackHeader}
          formatError={requestMessage}
        >
          <CompetitorsPage tournamentId={id} />
        </QueryBoundary>
      )}
    </TournamentScope>
  );
}
