"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Highlight } from "@/components/Highlight/Highlight";
import { PageContentHeader } from "@/components/PageContentHeader";
import { QueryBoundary } from "@/components/Query/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { rosterOptions } from "@/lib/competitors/queries";
import {
  tournamentEventsOptions,
  tournamentRingsOptions,
  useTournament,
} from "@/lib/tournaments/queries";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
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
  const date = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeZone,
  }).format(new Date(tournament.startTimestamp));

  return (
    <>
      <PageContentHeader
        title={tournament.name}
        eyebrow="Tournament Setup"
        description={
          <>
            <time dateTime={tournament.startTimestamp}>{date}</time>
            {" · "}
            {tournament.venue}
          </>
        }
        actionBar={
          <Button type="button" disabled>
            Edit Tournament
          </Button>
        }
      />

      <div className={styles.overview}>
        <QueryBoundary loading="Loading tournament counts…">
          <TournamentActivity tournamentId={tournamentId} />
        </QueryBoundary>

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
      </div>
    </>
  );
}

function TournamentActivity({ tournamentId }: { tournamentId: number }) {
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
          <h2 id="event-setup-heading">Event setup</h2>
          <Button type="button" variant="outline" disabled>
            Add event
          </Button>
        </div>
        {events.length === 0 && (
          <Alert
            tone="empty"
            title={<h3>No Events</h3>}
            message="Create a new event to get started"
          />
        )}
      </section>
    </>
  );
}
