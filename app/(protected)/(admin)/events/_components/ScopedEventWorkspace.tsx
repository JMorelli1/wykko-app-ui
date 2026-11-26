"use client";

import { Alert } from "@/components/ui/alert";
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
        <Alert
          tone="empty"
          message="No tournaments yet."
          action={
            <>
              <Link href="/overview">Create a tournament</Link> before adding
              events.
            </>
          }
        />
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
