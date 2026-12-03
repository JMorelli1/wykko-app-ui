"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { ApiError } from "@/lib/api/errors";
import { eventOptions } from "@/lib/events/queries";
import styles from "./AssignedEventDetails.module.css";

export const scoringHref = (tournamentId: number, eventId: number) =>
  `/myevents/${eventId}?tournamentId=${tournamentId}`;

export const resultsHref = (tournamentId: number, eventId: number) =>
  `/myevents/${eventId}/results?tournamentId=${tournamentId}`;

/** Parses the route id and loads the assigned event it names. */
export function useAssignedEvent(tournamentId: number, routeId: string) {
  const parsedId = Number(routeId);
  const valid = /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(parsedId);
  const eventId = valid ? parsedId : 0;
  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: valid,
  });
  const missing = event.error instanceof ApiError && event.error.status === 404;
  return {
    valid,
    eventId,
    event,
    missing,
    saved: missing ? undefined : event.data,
  };
}

export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <LinkButton variant="outline" href={href}>
      <ArrowLeft aria-hidden="true" />
      {children}
    </LinkButton>
  );
}

/** The page shown while an assigned event is invalid, missing, or loading. */
export function AssignedEventUnavailable({
  title,
  backLink,
  state: { valid, event, missing },
}: {
  title: string;
  backLink: ReactNode;
  state: ReturnType<typeof useAssignedEvent>;
}) {
  return (
    <div className={styles.page}>
      <PageContentHeader
        title={title}
        eyebrow="Scorekeeper"
        extraActions={backLink}
        className={styles.header}
      />
      {!valid ? (
        <Alert
          title="Invalid event link."
          message="Return to My Events and open an assigned event."
        />
      ) : event.isError ? (
        <Alert
          title={missing ? "Event not available." : "Unable to open event."}
          message={
            missing
              ? "This event is not assigned to you or is no longer available."
              : event.error.message
          }
          action={
            !missing && (
              <Button variant="link" onClick={() => void event.refetch()}>
                Try again
              </Button>
            )
          }
        />
      ) : (
        <Alert tone="loading" message="Loading event…" />
      )}
    </div>
  );
}
