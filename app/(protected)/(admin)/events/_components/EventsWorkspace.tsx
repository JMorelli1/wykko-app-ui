"use client";

import { EventsList } from "./EventsList";
import { EventsTournamentScope } from "./EventsTournamentScope";

export function EventsWorkspace() {
  return (
    <EventsTournamentScope>
      {(id) => <EventsList tournamentId={id} />}
    </EventsTournamentScope>
  );
}
