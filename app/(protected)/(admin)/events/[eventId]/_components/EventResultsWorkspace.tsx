"use client";

import { AssignedEventResults } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/results/_components/AssignedEventResults";
import { adminEventLinks } from "@/lib/events/url";
import { EventsTournamentScope } from "../../_components/EventsTournamentScope";

/** Admin results review and posting, on the scorekeeper's results screen. */
export function EventResultsWorkspace({ eventId }: { eventId: string }) {
  return (
    <EventsTournamentScope>
      {(id, { closed }) => (
        <AssignedEventResults
          tournamentId={id}
          routeId={eventId}
          closed={closed}
          links={adminEventLinks}
        />
      )}
    </EventsTournamentScope>
  );
}
