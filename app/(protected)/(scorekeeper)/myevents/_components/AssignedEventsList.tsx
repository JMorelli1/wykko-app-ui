"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { DisplayCard } from "@/components/DisplayCard/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid/DisplayCardGrid";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentEventsOptions } from "@/lib/tournaments/queries";

const statusBadges = {
  SETUP: { label: "Setup", variant: "inactive" },
  IN_PROGRESS: { label: "In progress", variant: "info" },
  FINISHED: { label: "Finished", variant: "success" },
} as const;

export function AssignedEventsList({
  tournamentId,
}: {
  tournamentId: number;
}) {
  const events = useQuery(tournamentEventsOptions(tournamentId));

  useEffect(() => {
    redirectIfSignedOut(events.error);
  }, [events.error]);

  if (events.isPending) {
    return <StatusMessage>Loading assigned events…</StatusMessage>;
  }

  if (events.isError) {
    return (
      <>
        <PageContentHeader
          title="My Events"
          eyebrow="Scorekeeper"
          description="View the tournament events assigned to you."
        />

        <Alert
          title="Unable to load assigned events."
          message={
            <>
              Please try again.{" "}
              <Button variant="link" onClick={() => void events.refetch()}>
                Try again
              </Button>
            </>
          }
        />
      </>
    );
  }

  return (
    <section aria-labelledby="assigned-events-heading">
      <PageContentHeader
        title="My Events"
        titleId="assigned-events-heading"
        eyebrow="Scorekeeper"
        description="View the tournament events assigned to you."
      />

      {events.data.length === 0 ? (
        <StatusMessage>
          You do not have any events assigned for this tournament.
        </StatusMessage>
      ) : (
        <DisplayCardGrid>
          {events.data.map((event) => (
            <DisplayCard
              key={event.eventId}
              title={event.name}
              badge={statusBadges[event.status]}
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