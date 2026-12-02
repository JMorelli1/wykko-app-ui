"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { eventOptions } from "@/lib/events/queries";
import { StatusMessage } from "@/components/ui/status-message";
import type { EventResults } from "@/lib/scores/client";
import { publishedResultsOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import styles from "./EventResults.module.css";

export function StandingsTable({ results }: { results: EventResults }) {
  return (
    <div className={styles.tableContainer}>
      <table className={styles.table} aria-label="Standings">
        <thead>
          <tr>
            <th scope="col">Place</th>
            <th scope="col">Competitor</th>
            <th scope="col">Placement total</th>
            <th scope="col">Average placement</th>
          </tr>
        </thead>
        <tbody>
          {results.standings.map((standing) => (
            <tr key={standing.eventEntryId}>
              <td>{standing.place ?? "—"}</td>
              <th scope="row">
                {standing.firstName} {standing.lastName}
              </th>
              <td>{standing.placementTotal}</td>
              <td>{standing.average}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PublishedResults({
  tournamentId,
  eventId,
  presentation = false,
  locked = true,
}: {
  tournamentId: number;
  eventId: number;
  presentation?: boolean;
  locked?: boolean;
}) {
  const results = useQuery(publishedResultsOptions(tournamentId, eventId));
  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: presentation,
  });

  useEffect(() => {
    redirectIfSignedOut(results.error);
  }, [results.error]);

  return (
    <section
      aria-label="Published results"
      className={presentation ? styles.presentation : styles.results}
    >
      {presentation ? (
        <h1>{event.data?.name ?? "Published results"}</h1>
      ) : (
        <>
          <div className={styles.actions}>
            <h2>Published results</h2>
            <LinkButton
              variant="outline"
              href={`/results/${tournamentId}/${eventId}`}
            >
              Presentation view
            </LinkButton>
          </div>
          {locked && (
            <StatusMessage>
              Scores posted. Event changes are locked.
            </StatusMessage>
          )}
        </>
      )}
      {results.isPending && (
        <StatusMessage>Loading published results…</StatusMessage>
      )}
      {results.isError && (
        <Alert
          title="Unable to load published results."
          message={
            <>
              {results.error.message}{" "}
              <Button variant="link" onClick={() => void results.refetch()}>
                Try again
              </Button>
            </>
          }
        />
      )}
      {results.data && <StandingsTable results={results.data} />}
    </section>
  );
}
