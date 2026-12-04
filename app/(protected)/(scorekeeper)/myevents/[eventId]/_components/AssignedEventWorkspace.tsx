"use client";

import { AssignedTournamentScope } from "../../_components/AssignedTournamentScope";
import { AssignedEventDetails } from "./AssignedEventDetails";

export function AssignedEventWorkspace({ eventId }: { eventId: string }) {
  return (
    <AssignedTournamentScope requireTournamentId>
      {(id, { closed }) => (
        <AssignedEventDetails
          tournamentId={id}
          routeId={eventId}
          closed={closed}
        />
      )}
    </AssignedTournamentScope>
  );
}
