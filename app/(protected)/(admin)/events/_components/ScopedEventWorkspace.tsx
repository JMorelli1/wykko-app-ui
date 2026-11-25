"use client";

import Link from "next/link";
import { PageContentHeader } from "@/components/PageContentHeader";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { EventsList } from "./EventsList";
import { EventDetails } from "./EventDetails";

export function ScopedEventWorkspace({ eventId }: { eventId?: string }) {
  const fallbackHeader = <PageContentHeader title="Tournament events" />;

  return (
    <TournamentScope
      fallbackHeader={fallbackHeader}
      empty={
        <p>
          No tournaments yet. <Link href="/overview">Create a tournament</Link>{" "}
          before adding events.
        </p>
      }
    >
      {(id) =>
        eventId === undefined ? (
          <EventsList tournamentId={id} />
        ) : (
          <EventDetails key={eventId} tournamentId={id} routeId={eventId} />
        )
      }
    </TournamentScope>
  );
}
