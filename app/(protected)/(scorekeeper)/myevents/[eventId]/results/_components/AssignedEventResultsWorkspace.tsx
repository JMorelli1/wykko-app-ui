"use client";

import { AssignedEventResults } from "./AssignedEventResults";
import { AssignedTournamentScope } from "../../../_components/AssignedTournamentScope";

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
