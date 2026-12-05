"use client";

import { Highlight } from "@/components/Highlight";
import { PageContentHeader } from "@/components/PageContentHeader";
import { QueryBoundary } from "@/components/QueryBoundary";
import { TournamentCreationDialog } from "@/components/TournamentCreationDialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { rosterOptions } from "@/lib/competitors/queries";
import type { SavedEvent } from "@/lib/events/client";
import type { EventStage } from "@/lib/events/status";
import { adminEventLinks } from "@/lib/events/url";
import type { SavedScore } from "@/lib/scores/client";
import { scoreOptions } from "@/lib/scores/queries";
import {
  tournamentEventsOptions,
  tournamentListOptions,
  tournamentRingsOptions,
  useTournament,
} from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { tournamentHref } from "@/lib/tournaments/url";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { scorekeeperName } from "@/lib/users/client";
import { scorekeepersOptions } from "@/lib/users/queries";
import {
  useQueries,
  useQuery,
  useSuspenseQueries,
} from "@tanstack/react-query";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  MapPin,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useId, useRef, useState, type ReactNode } from "react";
import { CloseTournamentDialog } from "./CloseTournamentDialog";
import styles from "./SelectedTournamentOverview.module.css";

/** How many events the overview shows before linking to the full list. */
const SAMPLE_SIZE = 3;

export function SelectedTournamentOverview({
  tournamentId,
}: {
  tournamentId: number;
}) {
  const { data: tournament } = useTournament(tournamentId);
  const timeZone = useBrowserTimeZone();
  const [closing, setClosing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const closeButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closeHintId = useId();

  const closed = isTournamentClosed(tournament);
  const noActiveTournament = useNoActiveTournament();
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
              <Button
                ref={editButton}
                type="button"
                onClick={() => setEditing(true)}
              >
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

      {noActiveTournament && (
        <div className={styles.notice}>
          <Alert
            tone="warning"
            title="No tournament is active."
            message="Create a tournament, or make one active from Manage tournaments in the account menu."
          />
        </div>
      )}

      {closed && (
        <div className={styles.notice}>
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
      </div>

      {creating && (
        <TournamentCreationDialog
          onClose={() => setCreating(false)}
          finalFocus={createButton}
          onCreated={({ tournamentId }) =>
            router.replace(tournamentHref("/overview", params, tournamentId), {
              scroll: false,
            })
          }
        />
      )}

      {editing && !closed && (
        <TournamentCreationDialog
          tournament={tournament}
          onClose={() => setEditing(false)}
          onSaved={() => setEditing(false)}
          finalFocus={editButton}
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
 * True once the tournament list has loaded and none of them is active, so
 * admins know to create or activate one. Unknown while loading or on error.
 */
function useNoActiveTournament() {
  const { data } = useQuery(tournamentListOptions());
  return data !== undefined && !data.some(({ status }) => status === "ACTIVE");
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
      {closed ? (
        // Closed tournaments have nothing running, so show what was posted.
        <EventSection
          tournamentId={tournamentId}
          events={events}
          heading="Posted results"
          status="FINISHED"
          filter="finished"
          linkLabel="See all posted results"
          empty="No events were posted for this tournament."
          showAllEvents
        />
      ) : (
        <>
          <EventSection
            tournamentId={tournamentId}
            events={events}
            heading="Events in progress"
            status="IN_PROGRESS"
            filter="in-progress"
            linkLabel="See all active events"
            empty="No events are in progress."
          />
          <EventSection
            tournamentId={tournamentId}
            events={events}
            heading="Completed events"
            status="FINISHED"
            filter="finished"
            linkLabel="See all completed events"
            empty="No events are completed yet."
          />
        </>
      )}
    </>
  );
}

function EventSection({
  tournamentId,
  events,
  heading,
  status,
  filter,
  linkLabel,
  empty,
  showAllEvents = false,
}: {
  tournamentId: number;
  events: SavedEvent[];
  heading: string;
  status: SavedEvent["status"];
  /** The events page `status` filter that lists every matching event. */
  filter: EventStage;
  linkLabel: string;
  empty: string;
  /** Offer a link to every event when nothing matches. */
  showAllEvents?: boolean;
}) {
  const params = useSearchParams();
  const headingId = useId();
  const matching = events.filter((event) => event.status === status);
  const sample = matching.slice(0, SAMPLE_SIZE);
  const finished = status === "FINISHED";
  const eventsHref = (stage?: EventStage) =>
    tournamentHref(
      stage ? `/events?status=${stage}` : "/events",
      params,
      tournamentId,
    );

  // Names and progress are extras: rows render without them while loading or
  // if a request fails.
  const scorekeepers = useQuery({
    ...scorekeepersOptions(),
    enabled: sample.some((event) => event.scorekeeperId !== null),
  });
  const names = new Map(
    scorekeepers.data?.map((user) => [user.id, scorekeeperName(user)]),
  );
  // Finished events show whether results were posted instead of progress.
  const scores = useQueries({
    queries: sample.map((event) => ({
      ...scoreOptions(tournamentId, event.eventId),
      enabled: !finished,
    })),
  });

  return (
    <section className={styles.events} aria-labelledby={headingId}>
      <div className={styles.eventHeader}>
        <div className={styles.eventHeading}>
          <h2 id={headingId}>{heading}</h2>
          <p className={styles.hint}>
            Showing {sample.length} of {matching.length}
          </p>
        </div>
        {matching.length > 0 && (
          <LinkButton
            variant="link"
            href={eventsHref(filter)}
            aria-label={linkLabel}
          >
            See all {matching.length}
            <ChevronRight aria-hidden="true" />
          </LinkButton>
        )}
      </div>
      {matching.length === 0 ? (
        <Alert
          tone="empty"
          message={empty}
          action={
            showAllEvents && events.length > 0 ? (
              <LinkButton variant="link" href={eventsHref()}>
                View all events
              </LinkButton>
            ) : undefined
          }
        />
      ) : (
        <ul className={styles.eventList} role="list">
          {sample.map((event, index) => (
            <EventSummary
              key={event.eventId}
              event={event}
              tournamentId={tournamentId}
              finished={finished}
              scorekeeper={
                event.scorekeeperId === null
                  ? null
                  : names.get(event.scorekeeperId)
              }
              scores={scores[index]?.data}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function EventSummary({
  event,
  tournamentId,
  finished,
  scorekeeper,
  scores,
}: {
  event: SavedEvent;
  tournamentId: number;
  /** Show whether results were posted instead of scoring progress. */
  finished: boolean;
  /** null when unassigned; undefined while the name is unknown. */
  scorekeeper: string | null | undefined;
  scores?: SavedScore[];
}) {
  const expected =
    event.entryCount === undefined
      ? undefined
      : event.entryCount * event.judgeCount;
  const scored = scores?.filter(
    (score) => score.judgeChairNumber <= event.judgeCount,
  ).length;
  const progress =
    !finished && expected && scored !== undefined
      ? { scored: Math.min(scored, expected), expected }
      : undefined;
  const complete = progress && progress.scored === progress.expected;
  const detailsId = useId();
  const statusId = `${detailsId}-status`;
  // content is null when unassigned, or undefined when unknown and left out.
  const details: {
    key: string;
    icon: LucideIcon;
    content: ReactNode;
    missing?: string;
  }[] = [
    {
      key: "ring",
      icon: MapPin,
      content: event.ring ? event.ring.name : null,
      missing: "No ring",
    },
    {
      key: "scorekeeper",
      icon: UserRound,
      missing: "No scorekeeper",
      content:
        scorekeeper === null ? null : scorekeeper === undefined ? undefined : (
          <>
            <span className="sr-only">Scorekeeper</span> {scorekeeper}
          </>
        ),
    },
    {
      key: "competitors",
      icon: Users,
      content:
        event.entryCount === undefined
          ? undefined
          : `${event.entryCount} ${event.entryCount === 1 ? "competitor" : "competitors"}`,
    },
  ];
  const shown = details.filter((detail) => detail.content !== undefined);

  return (
    <li>
      <Link
        className={styles.eventRow}
        href={
          finished
            ? adminEventLinks(tournamentId, event.eventId).results
            : `/events/${event.eventId}?tournamentId=${tournamentId}`
        }
        aria-label={`Open Event ${event.name}`}
        aria-describedby={`${detailsId} ${statusId}`}
      >
        <span className={styles.eventMain}>
          <span className={styles.eventName}>{event.name}</span>
          <span id={detailsId} className={styles.eventMeta}>
            {shown.map(({ key, icon: Icon, content, missing }, index) => (
              <Fragment key={key}>
                {index > 0 && (
                  <>
                    <span className="sr-only">,</span>{" "}
                  </>
                )}
                {content === null ? (
                  <span className={styles.metaItem} data-missing>
                    <CircleAlert aria-hidden="true" />
                    {missing}
                  </span>
                ) : (
                  <span className={styles.metaItem}>
                    <Icon aria-hidden="true" />
                    {content}
                  </span>
                )}
              </Fragment>
            ))}
          </span>
        </span>

        <span className={styles.status}>
          {finished ? (
            event.resultState === "PUBLISHED" ? (
              <span
                id={statusId}
                className={styles.statusLabel}
                data-tone="success"
              >
                <CircleCheck aria-hidden="true" />
                Posted
              </span>
            ) : (
              <span
                id={statusId}
                className={styles.statusLabel}
                data-tone="warning"
              >
                <CircleAlert aria-hidden="true" />
                Not posted
              </span>
            )
          ) : (
            progress && (
              <>
                <span
                  id={statusId}
                  className={styles.statusLabel}
                  data-tone={complete ? "success" : undefined}
                >
                  {complete ? (
                    <>
                      <CircleCheck aria-hidden="true" />
                      Ready for results
                    </>
                  ) : (
                    <>
                      <span className={styles.count}>
                        {progress.scored} / {progress.expected}
                      </span>{" "}
                      scores
                    </>
                  )}
                </span>
                <span
                  className={styles.bar}
                  data-complete={complete || undefined}
                  aria-hidden="true"
                >
                  <span
                    style={{
                      inlineSize: `${(progress.scored / progress.expected) * 100}%`,
                    }}
                  />
                </span>
              </>
            )
          )}
        </span>

        <ChevronRight className={styles.chevron} aria-hidden="true" />
      </Link>
    </li>
  );
}
