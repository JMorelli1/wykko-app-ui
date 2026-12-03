"use client";

import { EventsTournamentScope } from "../../_components/EventsTournamentScope";
import { EventDetails } from "./EventDetails";

export function EventWorkspace({ eventId }: { eventId: string }) {
  return (
    <EventsTournamentScope>
      {(id) => (
        <EventDetails key={eventId} tournamentId={id} routeId={eventId} />
      )}
    </EventsTournamentScope>
  );
}
