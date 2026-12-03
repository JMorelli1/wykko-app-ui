"use client";

import { AssignedEventDetails } from "./AssignedEventDetails";
import { AssignedTournamentScope } from "../../_components/AssignedTournamentScope";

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
