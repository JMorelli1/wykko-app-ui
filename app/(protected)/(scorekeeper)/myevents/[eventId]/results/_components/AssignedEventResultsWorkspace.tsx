"use client";

import { AssignedTournamentScope } from "../../../_components/AssignedTournamentScope";
import { AssignedEventResults } from "./AssignedEventResults";

export function AssignedEventResultsWorkspace({
  eventId,
}: {
  eventId: string;
}) {
  return (
    <AssignedTournamentScope requireTournamentId>
      {(id, { closed }) => (
        <AssignedEventResults
          tournamentId={id}
          routeId={eventId}
          closed={closed}
        />
      )}
    </AssignedTournamentScope>
  );
}
