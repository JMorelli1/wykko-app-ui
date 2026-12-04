"use client";

import { TournamentScope } from "../../_components/TournamentScope";
import { EmptyTournamentOverview } from "./EmptyTournamentOverview";
import { SelectedTournamentOverview } from "./SelectedTournamentOverview";

export function OverviewWorkspace() {
  return (
    <TournamentScope empty={<EmptyTournamentOverview />}>
      {(id) => <SelectedTournamentOverview tournamentId={id} />}
    </TournamentScope>
  );
}
