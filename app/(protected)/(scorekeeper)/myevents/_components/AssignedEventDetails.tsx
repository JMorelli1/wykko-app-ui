"use client";

import { AssignedWorkspace } from "@/components/Workspace/AssignedWorkspace";
import { RingsideSetup } from "./RingsideSetup";
import {
  PublishedResults,
  StandingsTable,
} from "@/components/EventResults/EventResults";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LinkButton } from "@/components/ui/link-button";
import { ApiError } from "@/lib/api/errors";
import type { SavedEvent } from "@/lib/events/client";
import {
  cacheEvent,
  eventEntriesOptions,
  eventOptions,
} from "@/lib/events/queries";
import { eventStatusBadges } from "@/lib/events/status";
import { createScoreClient } from "@/lib/scores/client";
import { publishedResultsOptions, scoreOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ScoreEntryGrid } from "./ScoreEntryGrid";
import styles from "./AssignedEventDetails.module.css";

type EventProps = { tournamentId: number; routeId: string; closed?: boolean };
export function AssignedEventWorkspace(props: EventProps) {
  return (
    <AssignedWorkspace id={props.tournamentId}>
      {(closed) => <AssignedEventDetails {...props} closed={closed} />}
    </AssignedWorkspace>
  );
}
export function AssignedEventDetails(props: EventProps) {
  return (
    <AssignedEvent key={props.tournamentId + "/" + props.routeId} {...props} />
  );
}
function AssignedEvent({ tournamentId, routeId, closed = false }: EventProps) {
  const [complete, setComplete] = useState(false);
  const parsedId = Number(routeId);
  const valid = /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(parsedId);

  const eventId = valid ? parsedId : 0;

  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: valid,
  });
  const missing = event.error instanceof ApiError && event.error.status === 404;

  const saved = missing ? undefined : event.data;

  const published = saved?.resultState === "PUBLISHED";
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const pendingSaves = useRef(0);
  const [saving, setSaving] = useState(false);
  const postButton = useRef<HTMLButtonElement>(null);
  const posting = useRef(false);
  const scoresHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const publishedSection = useRef<HTMLDivElement>(null);
  const calculation = useMutation({
    mutationFn: () => createScoreClient(tournamentId, eventId).calculate(),
    onError: redirectIfSignedOut,
  });
  const post = useMutation({
    mutationFn: (target: SavedEvent) =>
      createScoreClient(target.tournamentId, target.eventId).post(),
    onSuccess: async (_, postedEvent) => {
      queryClient.removeQueries({
        queryKey: publishedResultsOptions(tournamentId, eventId).queryKey,
        exact: true,
      });
      await cacheEvent(queryClient, {
        ...postedEvent,
        status: "FINISHED",
        resultState: "PUBLISHED",
      });
      setConfirming(false);
      calculation.reset();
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
  const phase = published ? "published" : calculation.data ? "review" : "entry";
  const previousPhase = useRef(phase);

  useEffect(() => {
    const previous = previousPhase.current;
    previousPhase.current = phase;

    if (previous === phase) return;
    if (phase === "review") reviewHeading.current?.focus();
    if (phase === "entry" && previous === "review") {
      scoresHeading.current?.focus();
    }
    if (phase === "published" && previous === "review") {
      // The dialog restores focus on close before the published view takes it.
      const frame = requestAnimationFrame(() =>
        publishedSection.current?.focus(),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [phase]);

  useEffect(() => {
    [event.error, entries.error, scores.error].some(redirectIfSignedOut);
  }, [event.error, entries.error, scores.error]);

  const backLink = (
    <LinkButton
      variant="outline"
      href={`/myevents?tournamentId=${tournamentId}`}
    >
      <ArrowLeft aria-hidden="true" />
      Back to My Events
    </LinkButton>
  );

  if (!valid || !saved) {
    return (
      <div className={styles.page}>
        <PageContentHeader
          title="Event details"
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

  return (
    <section
      className={styles.page}
      aria-labelledby="scorekeeper-event-heading"
    >
      <PageContentHeader
        title={saved.name}
        titleId="scorekeeper-event-heading"
        eyebrow="Scorekeeper"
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

      {!closed && phase === "entry" && entries.data && (
        <fieldset
          className={styles.controls}
          disabled={saving || calculation.isPending}
        >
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
      {published && (
        <div
          className={styles.panel}
          role="group"
          aria-label="Published standings"
          ref={publishedSection}
          tabIndex={-1}
        >
          <PublishedResults tournamentId={tournamentId} eventId={eventId} />
        </div>
      )}

      {!closed && !published && calculation.data && (
        <section aria-label="Results review" className={styles.panel}>
          <h2 ref={reviewHeading} tabIndex={-1}>
            Review results
          </h2>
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
              Post scores
            </Button>
          </div>
        </section>
      )}

      {confirming && !closed && !published && (
        <Dialog
          title="Post scores?"
          description="Posting these results locks scores, entries, and scoring setup for this event."
          busy={post.isPending}
          finalFocus={() => postButton.current ?? false}
          onClose={() => setConfirming(false)}
        >
          <div className={styles.confirmation}>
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

      <section className={styles.panel} aria-labelledby="assigned-event-scores">
        <h2 id="assigned-event-scores" ref={scoresHeading} tabIndex={-1}>
          {published ? "Judge scores" : "Score entry"}
        </h2>

        {!closed && phase === "entry" && saved.ring && (
          <p className={styles.hint} id="assigned-event-score-hint">
            Enter scores from 0 to 10 with up to 3 decimal places. Scores save
            when you leave a field.
          </p>
        )}

        {scores.isPending && <Alert tone="loading" message="Loading scores…" />}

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
            disabled={
              closed ||
              !saved.ring ||
              published ||
              calculation.isPending ||
              Boolean(calculation.data)
            }
            describedBy={
              phase === "entry" && saved.ring
                ? "assigned-event-score-hint"
                : undefined
            }
            onCompleteChange={setComplete}
            onSaved={(score) => {
              const key = scoreOptions(tournamentId, eventId).queryKey;
              queryClient.setQueryData<typeof scores.data>(key, (previous) => [
                ...(previous ?? []).filter(
                  (s) =>
                    s.eventEntryId !== score.eventEntryId ||
                    s.judgeChairNumber !== score.judgeChairNumber,
                ),
                score,
              ]);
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

        {!saved.ring && !published && (
          <Alert
            tone="warning"
            title="Score entry unavailable."
            message="A ring must be assigned before scores can be entered."
          />
        )}

        {!closed && !published && !calculation.data && (
          <>
            {saving && (
              <Alert
                tone="loading"
                message="Saving scores before calculation…"
              />
            )}
            {calculation.isPending && (
              <Alert tone="loading" message="Calculating results…" />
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
                disabled={
                  !complete ||
                  !saved.ring ||
                  !entries.data?.length ||
                  !scores.data ||
                  saving ||
                  calculation.isPending
                }
                onClick={() => {
                  if (pendingSaves.current === 0) calculation.mutate();
                }}
              >
                {calculation.isPending ? "Calculating…" : "Calculate results"}
              </Button>
            </div>
          </>
        )}
      </section>
    </section>
  );
}
