"use client";

import { AssignedEventsList } from "./AssignedEventsList";
import { AssignedTournamentScope } from "./AssignedTournamentScope";

export function MyEventsWorkspace() {
  return (
    <AssignedTournamentScope>
      {(id, { closed }) => (
        <AssignedEventsList tournamentId={id} closed={closed} />
      )}
    </AssignedTournamentScope>
  );
}
