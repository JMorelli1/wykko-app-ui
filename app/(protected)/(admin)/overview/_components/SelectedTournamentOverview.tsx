"use client";

import { Highlight } from "@/components/Highlight";
import { PageContentHeader } from "@/components/PageContentHeader";
import { QueryBoundary } from "@/components/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { rosterOptions } from "@/lib/competitors/queries";
import type { SavedEvent } from "@/lib/events/client";
import { eventStatusBadges } from "@/lib/events/status";
import {
  tournamentEventsOptions,
  tournamentRingsOptions,
  useTournament,
} from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { tournamentHref } from "@/lib/tournaments/url";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useQuery, useSuspenseQueries } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState } from "react";
import { CloseTournamentDialog } from "./CloseTournamentDialog";
import styles from "./SelectedTournamentOverview.module.css";
import { TournamentCreationDialog } from "./TournamentCreationDialog";

/** How many events the overview shows before linking to the full list. */
const SAMPLE_SIZE = 3;

const registrationSteps = [
  ["Register for this tournament", "Add the competitor information"],
  ["Choose their events", "Enter them into one or more events"],
  ["Assign their matches", "Set a match for their events"],
];

export function SelectedTournamentOverview({
  tournamentId,
}: {
  tournamentId: number;
}) {
  const { data: tournament } = useTournament(tournamentId);
  const timeZone = useBrowserTimeZone();
  const [closing, setClosing] = useState(false);
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const closeButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closeHintId = useId();

  const closed = isTournamentClosed(tournament);
  const closeBlocker = useCloseBlocker(tournamentId, !closed);
  const date = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeZone,
  }).format(new Date(tournament.startTimestamp));

  return (
    <>
      <PageContentHeader
        title={tournament.name}
        titleRef={heading}
        eyebrow={closed ? "Tournament Closed" : "Tournament Setup"}
        extraActions={
          closed ? <Badge variant="inactive">Closed</Badge> : undefined
        }
        description={
          <>
            <time dateTime={tournament.startTimestamp}>{date}</time>
            {" · "}
            {tournament.venue}
          </>
        }
        actionBar={
          closed ? (
            <div className={styles.headerActions}>
              <Button
                ref={createButton}
                type="button"
                onClick={() => setCreating(true)}
              >
                Create New Tournament
              </Button>
            </div>
          ) : (
            <div className={styles.headerActions}>
              <Button type="button" variant="outline" disabled>
                Edit Tournament
              </Button>
              <Button
                ref={closeButton}
                type="button"
                variant="destructive"
                disabled={closeBlocker !== undefined}
                aria-describedby={closeBlocker ? closeHintId : undefined}
                onClick={() => setClosing(true)}
              >
                Close Tournament
              </Button>
              {closeBlocker && (
                <p id={closeHintId} className={styles.closeHint}>
                  {closeBlocker}
                </p>
              )}
            </div>
          )
        }
      />

      {closed && (
        <div className={styles.closedNotice}>
          <Alert
            tone="info"
            message="This tournament is closed. Data and results remain viewable, and no further changes can be made."
          />
        </div>
      )}

      <div className={styles.overview}>
        <QueryBoundary loading="Loading tournament counts…">
          <TournamentActivity tournamentId={tournamentId} closed={closed} />
        </QueryBoundary>

        {!closed && (
          <section
            className={styles.registration}
            aria-labelledby="registration-heading"
          >
            <p className={styles.eyebrow}>Registration</p>
            <h2 id="registration-heading">Ready for the next competitor</h2>
            <ol className={styles.steps} role="list">
              {registrationSteps.map(([title, description], index) => (
                <li key={title}>
                  <span className={styles.stepNumber} aria-hidden="true">
                    {index + 1}
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <p>{description}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Button type="button" disabled>
              Register competitor
            </Button>
          </section>
        )}
      </div>

      {creating && closed && (
        <TournamentCreationDialog
          onClose={() => setCreating(false)}
          finalFocus={createButton}
          onCreated={(id) =>
            router.replace(tournamentHref("/overview", params, id), {
              scroll: false,
            })
          }
        />
      )}

      {closing && !closed && !closeBlocker && (
        <CloseTournamentDialog
          tournamentId={tournamentId}
          tournamentName={tournament.name}
          onClose={() => setClosing(false)}
          onClosed={() => {
            setClosing(false);
            heading.current?.focus();
          }}
          finalFocus={() =>
            closeButton.current?.isConnected
              ? closeButton.current
              : (heading.current ?? false)
          }
        />
      )}
    </>
  );
}

/**
 * Why the tournament cannot be closed yet, or undefined when it can. Every
 * event must have posted results first, including events still in setup.
 */
function useCloseBlocker(tournamentId: number, enabled: boolean) {
  const events = useQuery({
    ...tournamentEventsOptions(tournamentId),
    enabled,
  });
  if (!enabled) return undefined;
  if (!events.data) {
    return events.isError
      ? "Could not check event results. Refresh to try again."
      : "Checking event results…";
  }
  const unposted = events.data.filter(
    (event) => event.resultState !== "PUBLISHED",
  ).length;
  if (unposted === 0) return undefined;
  return `Post results for every event before closing. ${unposted} ${
    unposted === 1 ? "event has" : "events have"
  } unposted results.`;
}

function TournamentActivity({
  tournamentId,
  closed,
}: {
  tournamentId: number;
  closed: boolean;
}) {
  const params = useSearchParams();
  const [{ data: competitors }, { data: events }, { data: rings }] =
    useSuspenseQueries({
      queries: [
        rosterOptions(tournamentId),
        tournamentEventsOptions(tournamentId),
        tournamentRingsOptions(tournamentId),
      ],
    });

  // Closed tournaments have nothing running, so show what was posted instead.
  const list = closed
    ? {
        heading: "Posted results",
        status: "FINISHED",
        filter: "finished",
        linkLabel: "See all posted results",
        empty: "No events were posted for this tournament.",
      }
    : {
        heading: "Events in progress",
        status: "IN_PROGRESS",
        filter: "in-progress",
        linkLabel: "See all active events",
        empty: "No events are in progress.",
      };
  const matching = events.filter((event) => event.status === list.status);
  const eventsHref = (filter?: string) =>
    tournamentHref(
      filter ? `/events?status=${filter}` : "/events",
      params,
      tournamentId,
    );

  return (
    <>
      <dl className={styles.counts}>
        <Highlight
          title={competitors.length}
          subtitle="Competitors"
          asDefinition
        />
        <Highlight title={events.length} subtitle="Events" asDefinition />
        <Highlight title={rings.length} subtitle="Rings" asDefinition />
      </dl>
      <section aria-labelledby="active-events-heading">
        <div className={styles.eventHeader}>
          <h2 id="active-events-heading">
            {list.heading}
            {matching.length > 0 && (
              <>
                {" "}
                <span className={styles.eventCount}>({matching.length})</span>
              </>
            )}
          </h2>
          {matching.length > 0 && (
            <LinkButton variant="outline" href={eventsHref(list.filter)}>
              {list.linkLabel}
            </LinkButton>
          )}
        </div>
        {matching.length === 0 ? (
          <Alert
            tone="empty"
            message={list.empty}
            action={
              events.length > 0 ? (
                <LinkButton variant="link" href={eventsHref()}>
                  View all events
                </LinkButton>
              ) : undefined
            }
          />
        ) : (
          <ul className={styles.eventList} role="list">
            {matching.slice(0, SAMPLE_SIZE).map((event) => (
              <EventSummary
                key={event.eventId}
                event={event}
                tournamentId={tournamentId}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function EventSummary({
  event,
  tournamentId,
}: {
  event: SavedEvent;
  tournamentId: number;
}) {
  const badge = eventStatusBadges[event.status];
  const ringLabel = event.ring
    ? [event.ring.name, event.ring.location].filter(Boolean).join(" / ")
    : "Unassigned ring";
  const entriesLabel =
    event.entryCount === undefined
      ? `${event.judgeCount} judge positions`
      : `${event.entryCount} ${event.entryCount === 1 ? "entry" : "entries"}`;
  return (
    <li className={styles.eventCard}>
      <div className={styles.eventCardTop}>
        <h3>{event.name}</h3>
        <Badge variant={badge.variant}>{badge.label}</Badge>
      </div>
      <p className={styles.eventMeta}>
        {ringLabel} · {entriesLabel}
      </p>
      <LinkButton
        variant="outline"
        href={`/events/${event.eventId}?tournamentId=${tournamentId}`}
        aria-label={`Open Event ${event.name}`}
      >
        Open Event
      </LinkButton>
    </li>
  );
}
