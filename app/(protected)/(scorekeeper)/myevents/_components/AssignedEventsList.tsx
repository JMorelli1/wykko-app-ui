"use client";

import { DisplayCard } from "@/components/DisplayCard/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid/DisplayCardGrid";
import { PageContentHeader } from "@/components/PageContentHeader";
import { eventStatusBadges } from "@/lib/events/status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentEventsOptions } from "@/lib/tournaments/queries";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

export function AssignedEventsList({ tournamentId }: { tournamentId: number }) {
  const events = useQuery(tournamentEventsOptions(tournamentId));

  useEffect(() => {
    redirectIfSignedOut(events.error);
  }, [events.error]);

  if (events.isPending) {
    return <Alert tone="loading" message="Loading assigned events…" />;
  }

  return (
    <section aria-labelledby="assigned-events-heading">
      <PageContentHeader
        title="My Events"
        titleId="assigned-events-heading"
        eyebrow="Scorekeeper"
        description="View the tournament events assigned to you."
      />

      {events.isError && (
        <Alert
          title={
            events.data
              ? "Could not refresh assigned events."
              : "Unable to load assigned events."
          }
          action={
            <Button variant="link" onClick={() => void events.refetch()}>
              Try again
            </Button>
          }
        />
      )}
      {events.isSuccess && events.data.length === 0 ? (
        <Alert
          tone="empty"
          message={"You do not have any events assigned for this tournament."}
        />
      ) : (
        <DisplayCardGrid>
          {events.data?.map((event) => (
            <DisplayCard
              key={event.eventId}
              title={event.name}
              badge={eventStatusBadges[event.status]}
              fields={[
                {
                  id: "ring",
                  label: "Assigned Ring",
                  value: event.ring?.name ?? "Not assigned",
                },
                {
                  id: "competitors",
                  label: "Competitors",
                  value: event.entryCount ?? "Unavailable",
                },
                {
                  id: "judges",
                  label: "Judge Positions",
                  value: event.judgeCount,
                },
              ]}
              actions={
                <LinkButton
                  variant="outline"
                  href={`/myevents/${event.eventId}?tournamentId=${tournamentId}`}
                  aria-label={`Open ${event.name}`}
                >
                  Open
                </LinkButton>
              }
            />
          ))}
        </DisplayCardGrid>
      )}
    </section>
  );
}
