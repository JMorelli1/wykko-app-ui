"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CommonList, CommonListItem } from "@/components/CommonList";
import {
  PublishedResults,
  StandingsTable,
} from "@/components/EventResults/EventResults";
import styles from "@/components/EventResults/EventResults.module.css";
import { UnpostScores } from "@/components/EventResults/UnpostScores";
import { useSession } from "@/components/Session";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import type { SavedEvent } from "@/lib/events/client";
import {
  cacheEvent,
  eventEntriesOptions,
  eventOptions,
} from "@/lib/events/queries";
import { createScoreClient } from "@/lib/scores/client";
import { publishedResultsOptions, scoreOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentOptions } from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { ScoreEntryGrid } from "./ScoreEntryGrid";

export function AssignedEventDetails({
  tournamentId,
  routeId,
}: {
  tournamentId: number;
  routeId: string;
}) {
  return (
    <AssignedEvent
      key={`${tournamentId}/${routeId}`}
      tournamentId={tournamentId}
      routeId={routeId}
    />
  );
}

function AssignedEvent({
  tournamentId,
  routeId,
}: {
  tournamentId: number;
  routeId: string;
}) {
  const parsedId = Number(routeId);
  const valid = /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(parsedId);

  const eventId = valid ? parsedId : 0;

  const tournament = useQuery({
    ...tournamentOptions(tournamentId),
    enabled: valid,
    retry: false,
  });
  const closed = isTournamentClosed(tournament.data);

  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: valid,
  });
  const missing = event.error instanceof ApiError && event.error.status === 404;

  const saved = missing ? undefined : event.data;

  const { account } = useSession();
  const published = saved?.resultState === "PUBLISHED";
  const hasPublishedResults = published || saved?.resultState === "STALE";
  const canUnpost =
    tournament.isSuccess &&
    !closed &&
    account?.accountRole === "scorekeeper" &&
    saved?.scorekeeperId != null &&
    String(account.id) === String(saved.scorekeeperId);
  const readOnly = published || closed;
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [pendingSaves, setPendingSaves] = useState(0);
  const postButton = useRef<HTMLButtonElement>(null);
  const posting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const calculation = useMutation({
    mutationFn: () => createScoreClient(tournamentId, eventId).calculate(),
    onError: redirectIfSignedOut,
  });
  const post = useMutation({
    mutationFn: (target: SavedEvent) =>
      createScoreClient(target.tournamentId, target.eventId).post(),
    onSuccess: async (_, postedEvent) => {
      const publishedQuery = {
        queryKey: publishedResultsOptions(tournamentId, eventId).queryKey,
        exact: true,
      };
      await queryClient.cancelQueries(publishedQuery);
      await cacheEvent(queryClient, {
        ...postedEvent,
        status: "FINISHED",
        resultState: "PUBLISHED",
      });
      setConfirming(false);
      calculation.reset();
      await queryClient.invalidateQueries(publishedQuery);
    },
    onError: redirectIfSignedOut,
    onSettled: () => {
      posting.current = false;
    },
  });

  const entries = useQuery({
    ...eventEntriesOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });
  const scores = useQuery({
    ...scoreOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });

  useEffect(() => {
    [event.error, entries.error, scores.error].some(redirectIfSignedOut);
  }, [event.error, entries.error, scores.error]);

  if (!valid) {
    return (
      <>
        <PageContentHeader title="Event details" eyebrow="Scorekeeper" />

        <Alert
          title="Invalid event link."
          message="Return to My Events and open an assigned event."
        />
      </>
    );
  }

  if (!saved) {
    return (
      <>
        <PageContentHeader title="Event details" eyebrow="Scorekeeper" />

        {event.isError ? (
          <Alert
            title={missing ? "Event not available." : "Unable to open event."}
            message={
              missing
                ? "This event is not assigned to you or is no longer available."
                : event.error.message
            }
          />
        ) : (
          <StatusMessage>Loading event…</StatusMessage>
        )}
      </>
    );
  }

  return (
    <section aria-labelledby="scorekeeper-event-heading">
      <PageContentHeader
        title={saved.name}
        titleId="scorekeeper-event-heading"
        titleRef={heading}
        eyebrow="Scorekeeper"
        description={
          closed ? "Assigned event · Tournament closed" : "Assigned event"
        }
        extraActions={
          <LinkButton
            variant="outline"
            href={`/myevents?tournamentId=${tournamentId}`}
            aria-label="Back to my events"
          >
            <ArrowLeft aria-hidden="true" />
          </LinkButton>
        }
      />

      <dl>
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
          <dd>{saved.status}</dd>
        </div>
      </dl>

      {closed && !published && (
        <StatusMessage>
          This tournament is closed. Score entry is disabled.
        </StatusMessage>
      )}

      {hasPublishedResults && (
        <PublishedResults
          tournamentId={tournamentId}
          eventId={eventId}
          locked={published}
        />
      )}

      {published && canUnpost && (
        <UnpostScores event={saved} onSuccess={calculation.reset} />
      )}

      {!readOnly && calculation.data && (
        <section aria-label="Results review" className={styles.results}>
          <h2>Review results</h2>
          <StandingsTable results={calculation.data} />
          <div className={styles.actions}>
            <Button variant="outline" onClick={() => calculation.reset()}>
              Back to scores
            </Button>
            <Button
              ref={postButton}
              onClick={() => {
                post.reset();
                setConfirming(true);
              }}
            >
              Post Scores
            </Button>
          </div>
        </section>
      )}

      {confirming && !readOnly && (
        <Dialog
          title="Post scores?"
          description="Posting these results locks scores, entries, and scoring setup for this event."
          busy={post.isPending}
          finalFocus={() => postButton.current ?? heading.current ?? false}
          onClose={() => setConfirming(false)}
        >
          <div className={styles.results}>
            {post.isError && (
              <Alert
                title="Unable to post scores."
                message={
                  post.error instanceof Error
                    ? post.error.message
                    : "Please try again."
                }
              />
            )}
            <div className={styles.actions}>
              <Button
                variant="outline"
                disabled={post.isPending}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
              <Button
                disabled={post.isPending}
                onClick={() => {
                  if (posting.current) return;
                  posting.current = true;
                  post.mutate(saved);
                }}
              >
                {post.isPending ? "Posting…" : "Confirm posting"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}

      <section aria-labelledby="assigned-event-scores">
        <h2 id="assigned-event-scores">Score Entry</h2>

        {scores.isPending && <StatusMessage>Loading scores…</StatusMessage>}

        {scores.isError && (
          <Alert title="Unable to load scores." message="Please try again." />
        )}

        {scores.data && entries.data && (
          <ScoreEntryGrid
            tournamentId={tournamentId}
            eventId={saved.eventId}
            judgeCount={saved.judgeCount}
            entries={entries.data}
            scores={scores.data}
            disabled={
              !saved.ring ||
              readOnly ||
              calculation.isPending ||
              Boolean(calculation.data)
            }
            onSavePendingChange={(change) =>
              setPendingSaves((count) => count + change)
            }
          />
        )}

        {!saved.ring && (
          <Alert
            title="Score entry unavailable."
            message="A ring must be assigned before scores can be entered."
          />
        )}

        {!readOnly && !calculation.data && (
          <>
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
            <Button
              disabled={
                !saved.ring ||
                !entries.data?.length ||
                !scores.data ||
                pendingSaves > 0 ||
                calculation.isPending
              }
              onClick={() => calculation.mutate()}
            >
              {calculation.isPending ? "Calculating…" : "Calculate results"}
            </Button>
          </>
        )}
      </section>

      <section aria-labelledby="assigned-event-competitors">
        <h2 id="assigned-event-competitors">Competitors</h2>

        {entries.isPending && (
          <StatusMessage>Loading competitors…</StatusMessage>
        )}

        {entries.isError && (
          <Alert
            title="Unable to load competitors."
            message="Please try again."
          />
        )}

        {entries.data?.length === 0 && (
          <StatusMessage>No competitors in this event yet.</StatusMessage>
        )}

        {!!entries.data?.length && (
          <CommonList aria-label="Event competitors">
            {entries.data.map((entry) => (
              <CommonListItem
                key={entry.eventEntryId}
                title={`${entry.firstName} ${entry.lastName}`}
                subtitle={`Entry #${entry.eventEntryId}`}
              />
            ))}
          </CommonList>
        )}
      </section>
    </section>
  );
}
