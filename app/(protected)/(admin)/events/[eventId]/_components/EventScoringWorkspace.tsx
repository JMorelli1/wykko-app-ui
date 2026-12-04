"use client";

import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/_components/AssignedEventDetails";
import { adminEventLinks } from "@/lib/events/url";
import { EventsTournamentScope } from "../../_components/EventsTournamentScope";

/** Admin score correction, on the scorekeeper's scoring screen. */
export function EventScoringWorkspace({ eventId }: { eventId: string }) {
  return (
    <EventsTournamentScope>
      {(id, { closed }) => (
        <AssignedEventDetails
          tournamentId={id}
          routeId={eventId}
          closed={closed}
          links={adminEventLinks}
          eyebrow="Score correction"
        />
      )}
    </EventsTournamentScope>
  );
}
