"use client";

import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSuspenseQueries } from "@tanstack/react-query";
import { Highlight } from "@/components/Highlight/Highlight";
import { PageContentHeader } from "@/components/PageContentHeader";
import { QueryBoundary } from "@/components/Query/QueryBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { rosterOptions } from "@/lib/competitors/queries";
import {
  tournamentEventsOptions,
  tournamentRingsOptions,
  useTournament,
} from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { CloseTournamentDialog } from "./CloseTournamentDialog";
import { TournamentCreationDialog } from "./TournamentCreationDialog";
import { tournamentHref } from "@/lib/tournaments/url";
import styles from "./SelectedTournamentOverview.module.css";

const registrationSteps = [
  ["Register for this tournament", "Add the competitor information"],
  ["Choose their events", "Enter them into one or more events"],
  ["Assign their matches", "Set a match for their events"],
];

export default function SelectedTournamentOverview({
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

  const closed = isTournamentClosed(tournament);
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
                onClick={() => setClosing(true)}
              >
                Close Tournament
              </Button>
            </div>
          )
        }
      />

      {closed && (
        <div className={styles.closedNotice}>
          <StatusMessage>
            This tournament is closed. Data and results remain viewable, and no
            further changes can be made.
          </StatusMessage>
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
            <Button type="button" className={styles.primaryAction} disabled>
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

      {closing && !closed && (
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

function TournamentActivity({
  tournamentId,
  closed,
}: {
  tournamentId: number;
  closed: boolean;
}) {
  const [{ data: competitors }, { data: events }, { data: rings }] =
    useSuspenseQueries({
      queries: [
        rosterOptions(tournamentId),
        tournamentEventsOptions(tournamentId),
        tournamentRingsOptions(tournamentId),
      ],
    });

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
      <section aria-labelledby="event-setup-heading">
        <div className={styles.eventHeader}>
          <h2 id="event-setup-heading">
            {closed ? "Events & results" : "Event setup"}
          </h2>
          {!closed && (
            <Button type="button" variant="outline" disabled>
              Add event
            </Button>
          )}
        </div>
        {events.length === 0 ? (
          <div className={styles.noEvents}>
            <h3>No Events</h3>
            {!closed && <p>Create a new event to get started</p>}
          </div>
        ) : (
          <ul className={styles.eventList} role="list">
            {events.map((event) => {
              const ringLabel = event.ring
                ? [event.ring.name, event.ring.location]
                    .filter(Boolean)
                    .join(" / ")
                : "Unassigned ring";
              const entriesLabel =
                event.entryCount === undefined
                  ? `${event.judgeCount} judge positions`
                  : `${event.entryCount} ${event.entryCount === 1 ? "entry" : "entries"}`;
              return (
                <li key={event.eventId} className={styles.eventCard}>
                  <div className={styles.eventCardTop}>
                    <h3>{event.name}</h3>
                    <span className={styles.eventCode}>
                      EV-{String(event.eventId).padStart(3, "0")}
                    </span>
                  </div>
                  <p className={styles.eventMeta}>
                    {ringLabel} · {entriesLabel}
                  </p>
                  <LinkButton
                    variant="outline"
                    className={styles.openEvent}
                    href={`/events/${event.eventId}?tournamentId=${tournamentId}`}
                    aria-label={`Open Event ${event.name}`}
                  >
                    Open Event
                  </LinkButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
