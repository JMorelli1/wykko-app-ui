"use client";

import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { cacheEvent, eventEntriesOptions } from "@/lib/events/queries";
import { eventStatusBadges } from "@/lib/events/status";
import { scorekeeperEventLinks } from "@/lib/events/url";
import { draftResultsOptions, scoreOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styles from "./AssignedEventDetails.module.css";
import {
  AssignedEventUnavailable,
  BackLink,
  useAssignedEvent,
} from "./AssignedEventFrame";
import { RingsideSetup } from "./RingsideSetup";
import { ScoreEntryGrid } from "./ScoreEntryGrid";

type EventProps = {
  tournamentId: number;
  routeId: string;
  closed?: boolean;
  links?: typeof scorekeeperEventLinks;
  eyebrow?: string;
};
export function AssignedEventDetails(props: EventProps) {
  return (
    <AssignedEvent key={props.tournamentId + "/" + props.routeId} {...props} />
  );
}
function AssignedEvent({
  tournamentId,
  routeId,
  closed = false,
  links = scorekeeperEventLinks,
  eyebrow = "Scorekeeper",
}: EventProps) {
  const router = useRouter();
  const [complete, setComplete] = useState(false);
  const state = useAssignedEvent(tournamentId, routeId);
  const { eventId, event, saved } = state;
  const to = links(tournamentId, eventId);

  const published = saved?.resultState === "PUBLISHED";
  const finished = saved?.status === "FINISHED";
  const queryClient = useQueryClient();
  const pendingSaves = useRef(0);
  const [saving, setSaving] = useState(false);
  const results = to.results;

  const entries = useQuery({
    ...eventEntriesOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });
  const scores = useQuery({
    ...scoreOptions(tournamentId, eventId),
    enabled: Boolean(saved && !published),
  });

  // Always recalculate: Review then opens on standings from these exact scores.
  const calculation = useMutation({
    mutationFn: () =>
      queryClient.fetchQuery({
        ...draftResultsOptions(tournamentId, eventId),
        staleTime: 0,
      }),
    onSuccess: () => router.push(results),
    onError: redirectIfSignedOut,
  });

  useEffect(() => {
    [event.error, entries.error, scores.error].some(redirectIfSignedOut);
  }, [event.error, entries.error, scores.error]);

  const backLink = (
    <BackLink href={to.back} iconOnly={to.iconBack}>
      {to.backLabel}
    </BackLink>
  );

  if (!state.valid || !saved) {
    return (
      <AssignedEventUnavailable
        title="Event details"
        backLink={backLink}
        state={state}
      />
    );
  }

  const ready =
    complete &&
    Boolean(saved.ring) &&
    Boolean(entries.data?.length) &&
    Boolean(scores.data);

  return (
    <section
      className={styles.page}
      aria-labelledby="scorekeeper-event-heading"
    >
      <PageContentHeader
        title={saved.name}
        titleId="scorekeeper-event-heading"
        eyebrow={eyebrow}
        extraActions={backLink}
        className={styles.header}
      />

      {event.isError && (
        <Alert
          title="Could not refresh event details."
          action={
            <Button variant="link" onClick={() => void event.refetch()}>
              Try again
            </Button>
          }
        />
      )}
      <dl className={styles.summary}>
        <div>
          <dt>Assigned Ring</dt>
          <dd>{saved.ring?.name ?? "Not assigned"}</dd>
        </div>

        <div>
          <dt>Judge Positions</dt>
          <dd>{saved.judgeCount}</dd>
        </div>

        <div>
          <dt>Status</dt>
          <dd>
            <Badge variant={eventStatusBadges[saved.status].variant}>
              {eventStatusBadges[saved.status].label}
            </Badge>
          </dd>
        </div>

        <div>
          <dt>Competitors</dt>
          <dd>
            {entries.data?.length ??
              saved.entryCount ??
              (entries.isPending ? "Loading…" : "Unavailable")}
          </dd>
        </div>
      </dl>

      {/* The roster and ring stay locked once an event finishes, even after unposting. */}
      {!closed && !finished && entries.data && (
        <fieldset className={styles.controls} disabled={saving}>
          <RingsideSetup event={saved} entries={entries.data} />
        </fieldset>
      )}
      {entries.isError && (
        <Alert
          title="Unable to load roster."
          action={
            <Button onClick={() => void entries.refetch()}>Retry roster</Button>
          }
        />
      )}

      {published ? (
        <section
          className={styles.panel}
          aria-labelledby="assigned-event-posted"
        >
          <h2 id="assigned-event-posted">Results posted</h2>
          <Alert
            tone="info"
            message="Scores posted. Event changes are locked. To correct scores, unpost the results first."
          />
          <div className={styles.actions}>
            <LinkButton href={results}>
              View results
              <ChevronRight aria-hidden="true" />
            </LinkButton>
          </div>
        </section>
      ) : (
        <section
          className={styles.panel}
          aria-labelledby="assigned-event-scores"
        >
          <h2 id="assigned-event-scores">Score entry</h2>

          {finished && (
            <Alert
              tone="warning"
              title="Results unposted."
              message="Correct the scores, then recalculate and post the results again."
            />
          )}

          {!closed && saved.ring && (
            <p className={styles.hint} id="assigned-event-score-hint">
              Enter scores from 0 to 10 with up to 3 decimal places. Scores save
              when you leave a field.
            </p>
          )}

          {scores.isPending && (
            <Alert tone="loading" message="Loading scores…" />
          )}

          {scores.isError && (
            <Alert
              title={
                scores.data
                  ? "Could not refresh scores."
                  : "Unable to load scores."
              }
              action={
                <Button variant="link" onClick={() => void scores.refetch()}>
                  Try again
                </Button>
              }
            />
          )}

          {scores.data && !!entries.data?.length && (
            <ScoreEntryGrid
              tournamentId={tournamentId}
              eventId={saved.eventId}
              judgeCount={saved.judgeCount}
              entries={entries.data}
              scores={scores.data}
              disabled={closed || !saved.ring}
              describedBy={
                !closed && saved.ring ? "assigned-event-score-hint" : undefined
              }
              onCompleteChange={setComplete}
              onSaved={(score) => {
                const key = scoreOptions(tournamentId, eventId).queryKey;
                queryClient.setQueryData<typeof scores.data>(
                  key,
                  (previous) => [
                    ...(previous ?? []).filter(
                      (s) =>
                        s.eventEntryId !== score.eventEntryId ||
                        s.judgeChairNumber !== score.judgeChairNumber,
                    ),
                    score,
                  ],
                );
                // Any earlier draft standings no longer match the scores.
                queryClient.removeQueries({
                  queryKey: draftResultsOptions(tournamentId, eventId).queryKey,
                  exact: true,
                });
                calculation.reset();
                if (saved.status === "SETUP")
                  void cacheEvent(queryClient, {
                    ...saved,
                    status: "IN_PROGRESS",
                  });
              }}
              onSavePendingChange={(change) => {
                pendingSaves.current += change;
                setSaving(pendingSaves.current > 0);
              }}
            />
          )}

          {!saved.ring && (
            <Alert
              tone="warning"
              title="Score entry unavailable."
              message="A ring must be assigned before scores can be entered."
            />
          )}

          {!closed && (
            <div className={styles.calculate}>
              {!ready && saved.ring && (
                <p className={styles.hint} id="assigned-event-calculate-hint">
                  Enter every judge’s score for every competitor to calculate
                  results.
                </p>
              )}
              {calculation.isError && (
                <Alert
                  title="Unable to calculate results."
                  message={
                    calculation.error instanceof Error
                      ? calculation.error.message
                      : "Please try again."
                  }
                />
              )}
              <div className={styles.actions}>
                <Button
                  disabled={!ready || saving || calculation.isPending}
                  aria-describedby={
                    !ready && saved.ring
                      ? "assigned-event-calculate-hint"
                      : undefined
                  }
                  onClick={() => {
                    // A blur started by this click may have begun a save.
                    if (pendingSaves.current === 0) calculation.mutate();
                  }}
                >
                  {calculation.isPending ? "Calculating…" : "Calculate results"}
                  {!calculation.isPending && (
                    <ChevronRight aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
