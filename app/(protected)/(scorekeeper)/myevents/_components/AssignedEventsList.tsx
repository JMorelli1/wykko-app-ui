"use client";

import { AssignmentFlag } from "@/components/AssignmentFlag/AssignmentFlag";
import { DisplayCard } from "@/components/DisplayCard/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid/DisplayCardGrid";
import { PageContentHeader } from "@/components/PageContentHeader";
import { eventStatusBadges, readyToStartBadge } from "@/lib/events/status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import type { SavedEvent } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentEventsOptions } from "@/lib/tournaments/queries";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AssignAvailableRingDialog } from "./AssignAvailableRingDialog";

export function AssignedEventsList({ tournamentId }: { tournamentId: number }) {
  const events = useQuery(tournamentEventsOptions(tournamentId));
  const [assigning, setAssigning] = useState<SavedEvent>();
  const [notice, setNotice] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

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
        titleRef={heading}
        eyebrow="Scorekeeper"
        description="View the tournament events assigned to you."
      />
      <Alert tone="success" message={notice} />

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
              badge={
                event.status === "SETUP" && event.ring
                  ? readyToStartBadge
                  : eventStatusBadges[event.status]
              }
              fields={[
                {
                  id: "ring",
                  label: "Ring",
                  value: <AssignmentFlag name={event.ring?.name ?? null} />,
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
                event.status === "SETUP" &&
                !event.ring &&
                event.resultState !== "PUBLISHED" ? (
                  <Button
                    variant="outline"
                    aria-label={`Assign ring for ${event.name}`}
                    onClick={(click) => {
                      trigger.current = click.currentTarget;
                      setNotice("");
                      setAssigning(event);
                    }}
                  >
                    Assign Ring
                  </Button>
                ) : (
                  <LinkButton
                    variant="outline"
                    href={`/myevents/${event.eventId}?tournamentId=${tournamentId}`}
                    aria-label={`Open ${event.name}`}
                  >
                    Open
                  </LinkButton>
                )
              }
            />
          ))}
        </DisplayCardGrid>
      )}
      {assigning && (
        <AssignAvailableRingDialog
          event={assigning}
          onClose={() => setAssigning(undefined)}
          finalFocus={() =>
            trigger.current?.isConnected
              ? trigger.current
              : (heading.current ?? false)
          }
          onSuccess={() => {
            setNotice("Event ring assigned.");
            setAssigning(undefined);
          }}
        />
      )}
    </section>
  );
}
