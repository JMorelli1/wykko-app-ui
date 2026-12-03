"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Undo2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { SavedEvent } from "@/lib/events/client";
import { cacheEvent } from "@/lib/events/queries";
import {
  createScoreClient,
  type EventResults,
  type SavedScore,
} from "@/lib/scores/client";
import { publishedResultsOptions, scoreOptions } from "@/lib/scores/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import styles from "./EventResults.module.css";

type Standing = EventResults["standings"][number];

const PODIUM_PLACES = 4;

const averageFormat = new Intl.NumberFormat("en", {
  maximumFractionDigits: 2,
});
const scoreFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 3,
});
const ordinalRules = new Intl.PluralRules("en", { type: "ordinal" });
const ordinalSuffix: Record<Intl.LDMLPluralRule, string> = {
  zero: "th",
  one: "st",
  two: "nd",
  few: "rd",
  many: "th",
  other: "th",
};

export function ordinal(place: number) {
  return `${place}${ordinalSuffix[ordinalRules.select(place)]}`;
}

function placeTone(place: number | null) {
  if (place === 1) return "first";
  if (place === 2) return "second";
  if (place === 3) return "third";
  if (place === 4) return "fourth";
  return undefined;
}

function JudgeScores({
  id,
  judgeCount,
  scores,
}: {
  id: string;
  judgeCount: number;
  scores: SavedScore[];
}) {
  return (
    <div id={id} className={styles.judges}>
      <p className={styles.judgesTitle}>Judge scores</p>
      <ul className={styles.judgeList}>
        {Array.from({ length: judgeCount }, (_, index) => {
          const chair = index + 1;
          const score = scores.find((s) => s.judgeChairNumber === chair);
          return (
            <li key={chair} className={styles.judge}>
              <span className={styles.judgeLabel}>Judge {chair}</span>
              <span className={styles.judgeScore}>
                {score ? scoreFormat.format(score.score) : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StandingItem({
  standing,
  judgeCount,
  scores,
  podium,
  expanded,
  onToggle,
}: {
  standing: Standing;
  judgeCount: number;
  scores?: SavedScore[];
  podium: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const panelId = useId();
  const name = `${standing.firstName} ${standing.lastName}`;
  const tone = placeTone(standing.place);
  const placeLabel = standing.place
    ? `${ordinal(standing.place)} place`
    : "Unplaced";

  const summary = (
    <>
      {podium ? (
        <span className={styles.placeBadge} aria-hidden="true">
          {standing.place}
        </span>
      ) : (
        <span className={styles.rowPlace}>
          {standing.place ? (
            ordinal(standing.place)
          ) : (
            <>
              <span aria-hidden="true">—</span>
              <span className={styles.visuallyHidden}>Unplaced</span>
            </>
          )}
        </span>
      )}
      <span className={styles.identity}>
        {podium && <span className={styles.placeLabel}>{placeLabel}</span>}
        <span className={styles.name}>{name}</span>
        <span className={styles.total}>
          {standing.placementTotal} total points
        </span>
      </span>
      <span className={styles.metric}>
        <span className={styles.value}>
          {averageFormat.format(standing.average)}
        </span>
        <span className={styles.unit}>avg points</span>
      </span>
      {scores && (
        <ChevronDown
          className={styles.chevron}
          data-expanded={expanded}
          aria-hidden="true"
        />
      )}
    </>
  );

  return (
    <li
      className={podium ? styles.card : styles.row}
      data-place={tone}
      data-expanded={Boolean(scores) && expanded}
    >
      {scores ? (
        <button
          type="button"
          className={styles.summary}
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={onToggle}
        >
          {summary}
        </button>
      ) : (
        <div className={styles.summary}>{summary}</div>
      )}
      {scores && expanded && (
        <JudgeScores
          id={panelId}
          judgeCount={judgeCount}
          scores={scores.filter(
            (s) => s.eventEntryId === standing.eventEntryId,
          )}
        />
      )}
    </li>
  );
}

export function ResultsLeaderboard({
  results,
  scores,
  event,
  status,
}: {
  results: EventResults;
  scores?: SavedScore[];
  event?: Pick<SavedEvent, "name" | "ring">;
  status: "draft" | "posted";
}) {
  const podium = results.standings.filter(
    (s) => s.place !== null && s.place <= PODIUM_PLACES,
  );
  const others = results.standings.filter((s) => !podium.includes(s));
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(
    () => new Set(podium.slice(0, 1).map((s) => s.eventEntryId)),
  );
  const toggle = (id: number) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const subtitle = [event?.name, event?.ring?.name].filter(Boolean).join(" • ");

  const item = (standing: Standing, isPodium: boolean) => (
    <StandingItem
      key={standing.eventEntryId}
      standing={standing}
      judgeCount={results.judgeCount}
      scores={scores}
      podium={isPodium}
      expanded={expanded.has(standing.eventEntryId)}
      onToggle={() => toggle(standing.eventEntryId)}
    />
  );

  return (
    <div className={styles.leaderboard}>
      <div className={styles.meta}>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        {status === "posted" ? (
          <Badge variant="success" className={styles.status}>
            <Check aria-hidden="true" />
            Posted
          </Badge>
        ) : (
          <Badge variant="warning" className={styles.status}>
            Draft – not posted
          </Badge>
        )}
      </div>
      {podium.length > 0 && (
        <ul className={styles.podium} aria-label="Standings">
          {podium.map((s) => item(s, true))}
        </ul>
      )}
      {others.length > 0 && (
        <div className={styles.others}>
          <div className={styles.othersHeader}>
            <p className={styles.othersTitle}>Other competitors</p>
            {scores && (
              <p className={styles.othersHint}>Select to view judge scores</p>
            )}
          </div>
          <ul className={styles.otherList} aria-label="Other competitors">
            {others.map((s) => item(s, false))}
          </ul>
        </div>
      )}
      <p className={styles.legend}>
        Points are averaged across all judges. The highest average wins.
      </p>
    </div>
  );
}

function UnpostResults({
  event,
  onUnposted,
}: {
  event: SavedEvent;
  onUnposted?: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const unposting = useRef(false);
  const unpost = useMutation({
    mutationFn: () =>
      createScoreClient(event.tournamentId, event.eventId).unpost(),
    onSuccess: async () => {
      // Leave the published view first so it does not refetch removed results.
      await cacheEvent(queryClient, { ...event, resultState: "DRAFT" });
      queryClient.removeQueries({
        queryKey: publishedResultsOptions(event.tournamentId, event.eventId)
          .queryKey,
        exact: true,
      });
      setConfirming(false);
      onUnposted?.();
    },
    onError: redirectIfSignedOut,
    onSettled: () => {
      unposting.current = false;
    },
  });

  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        onClick={() => {
          unpost.reset();
          setConfirming(true);
        }}
      >
        <Undo2 aria-hidden="true" />
        Unpost results
      </Button>
      {confirming && (
        <Dialog
          title="Unpost results?"
          description="The results will be hidden and score entry unlocked so scores can be corrected. Recalculate and post again when you’re done. The roster, judge count, and ring stay locked."
          busy={unpost.isPending}
          finalFocus={() => trigger.current ?? false}
          onClose={() => setConfirming(false)}
        >
          <div className={styles.confirmation}>
            {unpost.isError && (
              <Alert
                title="Unable to unpost results."
                message={
                  unpost.error instanceof Error
                    ? unpost.error.message
                    : "Please try again."
                }
              />
            )}
            <div className={styles.dialogActions}>
              <Button
                variant="outline"
                disabled={unpost.isPending}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={unpost.isPending}
                onClick={() => {
                  if (unposting.current) return;
                  unposting.current = true;
                  unpost.mutate();
                }}
              >
                {unpost.isPending ? "Unposting…" : "Confirm unpost"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function PublishedResults({
  event,
  canUnpost = false,
  onUnposted,
}: {
  event: SavedEvent;
  /** Only the scorekeeper's results page, which leads back to scoring. */
  canUnpost?: boolean;
  onUnposted?: () => void;
}) {
  const { tournamentId, eventId } = event;
  const results = useQuery(publishedResultsOptions(tournamentId, eventId));
  const scores = useQuery(scoreOptions(tournamentId, eventId));

  useEffect(() => {
    [results.error, scores.error].some(redirectIfSignedOut);
  }, [results.error, scores.error]);

  return (
    <section aria-label="Published results" className={styles.results}>
      <div className={styles.actions}>
        <h2>Published results</h2>
        {canUnpost && <UnpostResults event={event} onUnposted={onUnposted} />}
      </div>
      <Alert tone="info" message="Scores posted. Event changes are locked." />
      {results.isPending && (
        <Alert tone="loading" message="Loading published results…" />
      )}
      {results.isError && (
        <Alert
          title={
            results.data
              ? "Could not refresh published results."
              : "Unable to load published results."
          }
          message={results.error.message}
          action={
            <Button variant="link" onClick={() => void results.refetch()}>
              Try again
            </Button>
          }
        />
      )}
      {results.data && scores.isError && !scores.data && (
        <Alert
          tone="warning"
          title="Judge scores are unavailable."
          action={
            <Button variant="link" onClick={() => void scores.refetch()}>
              Retry judge scores
            </Button>
          }
        />
      )}
      {results.data && (
        <ResultsLeaderboard
          results={results.data}
          scores={scores.data}
          event={event}
          status="posted"
        />
      )}
    </section>
  );
}
