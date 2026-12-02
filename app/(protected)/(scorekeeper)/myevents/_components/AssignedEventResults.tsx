"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalculateResultsPanel } from "@/components/EventResults/CalculateResultsPanel";
import {
  PublishedResults,
  ResultsLeaderboard,
} from "@/components/EventResults/EventResults";
import { PageContentHeader } from "@/components/PageContentHeader";
import { AssignedWorkspace } from "@/components/Workspace/AssignedWorkspace";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LinkButton } from "@/components/ui/link-button";
import type { SavedEvent } from "@/lib/events/client";
import { cacheEvent, eventEntriesOptions } from "@/lib/events/queries";
import { createScoreClient } from "@/lib/scores/client";
import { publishedResultsOptions, scoreOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  AssignedEventUnavailable,
  BackLink,
  scoringHref,
  useAssignedEvent,
} from "./AssignedEventFrame";
import styles from "./AssignedEventDetails.module.css";

type ResultsProps = { tournamentId: number; routeId: string; closed?: boolean };

export function AssignedEventResultsWorkspace(props: ResultsProps) {
  return (
    <AssignedWorkspace id={props.tournamentId}>
      {(closed) => <AssignedEventResults {...props} closed={closed} />}
    </AssignedWorkspace>
  );
}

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
}: ResultsProps) {
  const router = useRouter();
  const state = useAssignedEvent(tournamentId, routeId);
  const { eventId, event, saved } = state;
  const published = saved?.resultState === "PUBLISHED";
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const postButton = useRef<HTMLButtonElement>(null);
  const posting = useRef(false);
  const calculateHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const publishedSection = useRef<HTMLDivElement>(null);

  // Loaded while published too, so the calculate panel is ready after unposting.
  const entries = useQuery({
    ...eventEntriesOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });
  const scores = useQuery({
    ...scoreOptions(tournamentId, eventId),
    enabled: Boolean(saved),
  });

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

  // Next keeps this page mounted (hidden) after navigating away. Drop the draft
  // review when it hides, so returning after editing scores starts from Calculate.
  const resetCalculation = calculation.reset;
  useLayoutEffect(
    () => () => {
      resetCalculation();
      setConfirming(false);
    },
    [resetCalculation],
  );

  const phase = published ? "published" : calculation.data ? "review" : "ready";
  const previousPhase = useRef(phase);

  useEffect(() => {
    const previous = previousPhase.current;
    previousPhase.current = phase;
    if (previous === phase) return;
    if (phase === "review") reviewHeading.current?.focus();
    if (phase === "ready") calculateHeading.current?.focus();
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

  const scoring = scoringHref(tournamentId, eventId);
  const backLink = <BackLink href={scoring}>Back to scoring</BackLink>;

  if (!state.valid || !saved) {
    return (
      <AssignedEventUnavailable
        title="Results"
        backLink={backLink}
        state={state}
      />
    );
  }

  const entryIds = new Set(entries.data?.map((entry) => entry.eventEntryId));
  const scored = (scores.data ?? []).filter(
    (score) =>
      entryIds.has(score.eventEntryId) &&
      score.judgeChairNumber <= saved.judgeCount,
  );
  const complete =
    entryIds.size > 0 && scored.length === entryIds.size * saved.judgeCount;
  const ready = complete && Boolean(saved.ring);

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
        <div
          className={styles.panel}
          role="group"
          aria-label="Published standings"
          ref={publishedSection}
          tabIndex={-1}
        >
          <PublishedResults
            event={saved}
            canUnpost={!closed}
            onUnposted={() => router.push(scoring)}
          />
        </div>
      )}

      {phase === "review" && calculation.data && (
        <section aria-label="Results review" className={styles.panel}>
          <h2 ref={reviewHeading} tabIndex={-1}>
            Review results
          </h2>
          <ResultsLeaderboard
            results={calculation.data}
            scores={scores.data}
            event={saved}
            status="draft"
          />
          <div className={styles.actions}>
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

      {phase === "ready" && (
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
          {closed && (
            <Alert
              tone="info"
              message="This tournament is closed, so results can no longer be calculated."
            />
          )}
          {entries.data && scores.data && (
            <CalculateResultsPanel
              headingRef={calculateHeading}
              subtitle={[saved.name, saved.ring?.name]
                .filter(Boolean)
                .join(" • ")}
              entryCount={entryIds.size}
              judgeCount={saved.judgeCount}
              scoreCount={scored.length}
              checks={[
                { label: "Ring assigned", met: Boolean(saved.ring) },
                { label: "All scores entered", met: complete },
              ]}
              pending={calculation.isPending}
              error={calculation.error}
              disabled={!ready || closed || calculation.isPending}
              onCalculate={() => calculation.mutate()}
            />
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
