"use client";

import {
  PublishedResults,
  ResultsLeaderboard,
} from "@/components/EventResults";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LinkButton } from "@/components/ui/link-button";
import type { SavedEvent } from "@/lib/events/client";
import { cacheEvent, eventEntriesOptions } from "@/lib/events/queries";
import { scorekeeperEventLinks } from "@/lib/events/url";
import { createScoreClient } from "@/lib/scores/client";
import {
  draftResultsOptions,
  publishedResultsOptions,
  scoreOptions,
} from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AssignedEventUnavailable,
  BackLink,
  useAssignedEvent,
} from "../../_components/AssignedEventFrame";
import styles from "./AssignedEventResults.module.css";

type ResultsProps = {
  tournamentId: number;
  routeId: string;
  closed?: boolean;
  links?: typeof scorekeeperEventLinks;
};

export function AssignedEventResults(props: ResultsProps) {
  return (
    <EventResultsPage
      key={props.tournamentId + "/" + props.routeId}
      {...props}
    />
  );
}

function EventResultsPage({
  tournamentId,
  routeId,
  closed = false,
  links = scorekeeperEventLinks,
}: ResultsProps) {
  const router = useRouter();
  const state = useAssignedEvent(tournamentId, routeId);
  const { eventId, event, saved } = state;
  const published = saved?.resultState === "PUBLISHED";
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const postButton = useRef<HTMLButtonElement>(null);
  const posting = useRef(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const publishedHeading = useRef<HTMLHeadingElement>(null);

  const entries = useQuery({
    ...eventEntriesOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });
  const scores = useQuery({
    ...scoreOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });

  const entryIds = new Set(entries.data?.map((entry) => entry.eventEntryId));
  const judgeCount = saved?.judgeCount ?? 0;
  const scored = (scores.data ?? []).filter(
    (score) =>
      entryIds.has(score.eventEntryId) && score.judgeChairNumber <= judgeCount,
  );
  const complete =
    entryIds.size > 0 && scored.length === entryIds.size * judgeCount;
  const ready = complete && Boolean(saved?.ring);

  // Scoring fills this before navigating here; a refresh or direct link
  // calculates as soon as the scores are known to be complete.
  const draft = useQuery({
    ...draftResultsOptions(tournamentId, eventId),
    enabled: Boolean(saved) && !published && ready && !closed,
  });

  const post = useMutation({
    mutationFn: (target: SavedEvent) =>
      createScoreClient(target.tournamentId, target.eventId).post(),
    onSuccess: async (_, postedEvent) => {
      for (const options of [publishedResultsOptions, draftResultsOptions])
        queryClient.removeQueries({
          queryKey: options(tournamentId, eventId).queryKey,
          exact: true,
        });
      await cacheEvent(queryClient, {
        ...postedEvent,
        status: "FINISHED",
        resultState: "PUBLISHED",
      });
      setConfirming(false);
    },
    onError: redirectIfSignedOut,
    onSettled: () => {
      posting.current = false;
    },
  });

  const phase = published
    ? "published"
    : draft.data
      ? "review"
      : draft.isError
        ? "error"
        : ready && !closed
          ? "loading"
          : "notReady";
  // Starts empty so arriving straight on the review still announces it.
  const previousPhase = useRef<typeof phase>(undefined);

  // Move focus for screen readers when the view changes. The headings are not
  // controls, so their styles never draw a focus ring.
  useEffect(() => {
    const previous = previousPhase.current;
    previousPhase.current = phase;
    if (previous === phase) return;
    if (phase === "review") reviewHeading.current?.focus();
    if (phase === "published" && previous === "review") {
      // The dialog restores focus on close before the published view takes it.
      const frame = requestAnimationFrame(() =>
        publishedHeading.current?.focus(),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [phase]);

  useEffect(() => {
    [event.error, entries.error, scores.error, draft.error].some(
      redirectIfSignedOut,
    );
  }, [event.error, entries.error, scores.error, draft.error]);

  const to = links(tournamentId, eventId);
  const scoring = to.scoring;
  // Posted results are final, so send the scorekeeper on to their next event.
  // Admins always go back to their events list; review has Edit scores.
  const backLink =
    published || to.iconBack ? (
      <BackLink href={to.back} iconOnly={to.iconBack}>
        {to.backLabel}
      </BackLink>
    ) : (
      <BackLink href={scoring}>Back to scoring</BackLink>
    );

  if (!state.valid || !saved) {
    return (
      <AssignedEventUnavailable
        title="Results"
        backLink={backLink}
        state={state}
      />
    );
  }

  return (
    <section
      className={styles.page}
      aria-labelledby="scorekeeper-results-heading"
    >
      <PageContentHeader
        title={saved.name}
        titleId="scorekeeper-results-heading"
        eyebrow="Results"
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

      {phase === "published" && (
        <PublishedResults
          event={saved}
          canUnpost={!closed}
          headingRef={publishedHeading}
          onUnposted={() => router.push(scoring)}
        />
      )}

      {phase === "review" && draft.data && (
        <section aria-label="Results review" className={styles.review}>
          <div className={styles.reviewHeader}>
            <h2 ref={reviewHeading} tabIndex={-1}>
              Review results
            </h2>
            <p className={styles.hint}>
              Check the standings, then post them to lock the event.
            </p>
          </div>
          <ResultsLeaderboard
            results={draft.data}
            scores={scores.data}
            event={saved}
            status="draft"
          />
          <div className={styles.actionBar}>
            <LinkButton variant="outline" href={scoring}>
              Edit scores
            </LinkButton>
            <Button
              ref={postButton}
              disabled={closed}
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

      {phase === "loading" && (
        <Alert tone="loading" message="Calculating results…" />
      )}

      {phase === "error" && (
        <Alert
          title="Unable to calculate results."
          message={
            draft.error instanceof Error
              ? draft.error.message
              : "Please try again."
          }
          action={
            <Button variant="link" onClick={() => void draft.refetch()}>
              Try again
            </Button>
          }
        />
      )}

      {phase === "notReady" && (
        <>
          {!(entries.data && scores.data) &&
            (entries.isPending || scores.isPending) && (
              <Alert tone="loading" message="Loading scores…" />
            )}
          {(entries.isError || scores.isError) && (
            <Alert
              title="Unable to load scores."
              action={
                <Button
                  variant="link"
                  onClick={() => {
                    void entries.refetch();
                    void scores.refetch();
                  }}
                >
                  Try again
                </Button>
              }
            />
          )}
          {closed ? (
            <Alert
              tone="info"
              message="This tournament is closed, so results can no longer be calculated."
            />
          ) : (
            entries.data &&
            scores.data && (
              <Alert
                tone="warning"
                title="Results aren’t ready yet."
                message={
                  saved.ring
                    ? "Enter every judge’s score for every competitor, then calculate results from scoring."
                    : "Assign a ring and enter every score, then calculate results from scoring."
                }
                action={
                  <LinkButton variant="outline" href={scoring}>
                    Go to scoring
                  </LinkButton>
                }
              />
            )
          )}
        </>
      )}

      {confirming && phase === "review" && (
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
    </section>
  );
}
