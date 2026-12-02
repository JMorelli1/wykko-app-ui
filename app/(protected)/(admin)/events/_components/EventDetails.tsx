"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CommonList, CommonListItem } from "@/components/CommonList";
import { PublishedResults } from "@/components/EventResults/EventResults";
import { UnpostScores } from "@/components/EventResults/UnpostScores";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type EventEntry } from "@/lib/events/client";
import {
  cacheEvent,
  eventEntriesOptions,
  eventOptions,
} from "@/lib/events/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys, useTournament } from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { createUserClient } from "@/lib/users/client";
import styles from "../page.module.css";
import { AddEventCompetitorDialog } from "./AddEventCompetitorDialog";
import { AssignEventRingDialog } from "./AssignEventRingDialog";
import { RemoveEventCompetitorDialog } from "./RemoveEventCompetitorDialog";
import { EditEventDialog } from "./EventDialogs";
import { eventNotice } from "./eventNotice";

type Action = "edit" | "add" | "ring" | "remove";

export function EventDetails({
  tournamentId,
  routeId,
}: {
  tournamentId: number;
  routeId: string;
}) {
  const parsedId = Number(routeId);
  const valid = /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(parsedId);
  const eventId = valid ? parsedId : 0;

  const queryClient = useQueryClient();

  const [client] = useState(() => createEventClient(tournamentId));
  const [userClient] = useState(() => createUserClient());

  const { data: tournament } = useTournament(tournamentId);
  const closed = isTournamentClosed(tournament);

  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState("");
  const [removing, setRemoving] = useState<EventEntry>();

  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const event = useQuery({
    ...eventOptions(tournamentId, eventId),
    enabled: valid,
  });

  const scorekeepers = useQuery({
    queryKey: ["users", "scorekeepers"],
    queryFn: () => userClient.scorekeepers(),
  });

  const assignment = useMutation({
    mutationFn: (scorekeeperId: number | null) =>
      client.assignScorekeeper(eventId, scorekeeperId),
    onMutate: () => setNotice(""),
    onSuccess: async (updated) => {
      await cacheEvent(queryClient, updated);
      setNotice("Scorekeeper assignment updated.");
    },
    onError: (error) => {
      redirectIfSignedOut(error);
    },
  });

  const missing = event.error instanceof ApiError && event.error.status === 404;

  const saved = missing ? undefined : event.data;

  const entriesOptions = eventEntriesOptions(tournamentId, eventId);

  const entries = useQuery({
    ...entriesOptions,
    enabled: Boolean(saved),
  });

  const hasEvent = Boolean(saved);

  useEffect(() => {
    if (hasEvent) {
      heading.current?.focus();
    }
  }, [hasEvent]);

  useEffect(() => {
    [event.error, entries.error, scorekeepers.error].some(redirectIfSignedOut);
  }, [event.error, entries.error, scorekeepers.error]);

  const finalFocus = useCallback(
    () =>
      trigger.current?.isConnected && !trigger.current.disabled
        ? trigger.current
        : (heading.current ?? false),
    [],
  );

  function open(next: Action, button: HTMLButtonElement) {
    trigger.current = button;
    setNotice("");
    setAction(next);
  }

  function openRemove(entry: EventEntry, button: HTMLButtonElement) {
    setRemoving(entry);
    open("remove", button);
  }

  async function removeEntry(entry: EventEntry) {
    try {
      await client.removeEntry(eventId, entry.eventEntryId);
    } catch (failure) {
      // Keep the row visible; resync whatever the server says has changed.
      if (failure instanceof ApiError) {
        if (failure.code === "EVENT_POSTED")
          void queryClient.refetchQueries({
            queryKey: eventOptions(tournamentId, eventId).queryKey,
            exact: true,
          });
        if (failure.code === "EVENT_ENTRY_NOT_FOUND")
          void queryClient.refetchQueries({
            queryKey: entriesOptions.queryKey,
            exact: true,
          });
      }
      throw failure;
    }
    // The entry is gone server-side; drop it locally, then refetch for the authoritative list.
    await queryClient.cancelQueries({
      queryKey: entriesOptions.queryKey,
      exact: true,
    });
    queryClient.setQueryData<EventEntry[]>(entriesOptions.queryKey, (current) =>
      current?.filter(
        ({ eventEntryId }) => eventEntryId !== entry.eventEntryId,
      ),
    );
    for (const queryKey of [
      entriesOptions.queryKey,
      tournamentKeys.events(tournamentId),
      eventOptions(tournamentId, eventId).queryKey,
    ])
      void queryClient.invalidateQueries({ queryKey, exact: true });
    finish(
      `${entry.firstName} ${entry.lastName} was removed from this event. Event results need to be recalculated.`,
    );
  }

  function finish(message: string) {
    setNotice(message);
    setAction(undefined);
  }

  const back = (
    <LinkButton
      aria-label="Back to events"
      className={styles.back}
      variant="outline"
      href={`/events?tournamentId=${tournamentId}`}
    >
      <ArrowLeft aria-hidden="true" />
    </LinkButton>
  );

  const header = {
    eyebrow: closed ? "Tournament Closed" : "Event Setup",
    inlineActions: true,
    extraActions: back,
  };

  if (!saved) {
    return (
      <>
        <PageContentHeader {...header} title="Event details" />

        {!valid ? (
          <Alert
            title="Invalid event link."
            message="Return to Events and open an event from the list."
          />
        ) : event.isError ? (
          <Alert
            {...eventNotice(event.error, "Unable to open event.")}
            message={
              missing ? (
                "Return to Events and choose an available event."
              ) : (
                <>
                  {event.error.message}{" "}
                  <Button variant="link" onClick={() => void event.refetch()}>
                    Try again
                  </Button>
                </>
              )
            }
          />
        ) : (
          <StatusMessage>Loading event…</StatusMessage>
        )}
      </>
    );
  }

  const published = saved.resultState === "PUBLISHED";
  const locked = published || closed;
  const entriesLocked = locked || saved.status === "FINISHED";
  const ringAction = saved.ring == null ? "Assign ring" : "Change ring";

  const dialogControls = {
    onClose: () => setAction(undefined),
    finalFocus,
  };

  return (
    <section className={styles.details} aria-labelledby="event-heading">
      <PageContentHeader
        {...header}
        title={saved.name}
        titleId="event-heading"
        titleRef={heading}
        description={tournament.name}
        actionBar={
          closed ? undefined : (
            <Button
              className={styles.primaryOutline}
              variant="outline"
              disabled={published}
              onClick={(click) => open("edit", click.currentTarget)}
            >
              Edit event
            </Button>
          )
        }
      />

      {event.isError && (
        <Alert
          title="Unable to refresh event details."
          message={
            <Button variant="link" onClick={() => void event.refetch()}>
              Try again
            </Button>
          }
        />
      )}

      {notice && <StatusMessage>{notice}</StatusMessage>}
      {assignment.isError && (
        <Alert
          title="Unable to update scorekeeper assignment."
          message={
            assignment.error instanceof ApiError
              ? assignment.error.message
              : "Please try again."
          }
        />
      )}

      <dl className={styles.summary}>
        <div>
          <dt>Assigned Ring</dt>

          <dd>
            <span>{saved.ring?.name ?? "Unassigned"}</span>

            {!closed && (
              <Button
                className={styles.ringControl}
                variant="outline"
                size="sm"
                disabled={published}
                onClick={(click) => open("ring", click.currentTarget)}
              >
                {ringAction}
              </Button>
            )}
          </dd>
        </div>

        <div>
          <dt>Total Judge Positions</dt>
          <dd>{saved.judgeCount}</dd>
        </div>

        <div>
          <dt>Assigned Scorekeeper</dt>

          <dd>
            {scorekeepers.isPending ? (
              <StatusMessage>Loading scorekeepers…</StatusMessage>
            ) : scorekeepers.isError ? (
              <StatusMessage>Unable to load scorekeepers.</StatusMessage>
            ) : scorekeepers.data.length === 0 ? (
              <StatusMessage>No scorekeepers available.</StatusMessage>
            ) : (
              <select
                aria-label="Assigned scorekeeper"
                disabled={locked || assignment.isPending}
                value={saved.scorekeeperId ?? ""}
                onChange={(change) => {
                  if (locked) return;
                  const value = change.currentTarget.value;
                  assignment.mutate(value === "" ? null : Number(value));
                }}
              >
                <option value="">Unassigned</option>

                {scorekeepers.data.map((scorekeeper) => (
                  <option key={scorekeeper.id} value={scorekeeper.id}>
                    {scorekeeper.firstName && scorekeeper.lastName
                      ? `${scorekeeper.firstName} ${scorekeeper.lastName}`
                      : scorekeeper.email}
                  </option>
                ))}
              </select>
            )}
          </dd>
        </div>
      </dl>

      <section
        className={styles.competitors}
        aria-labelledby="event-competitors-heading"
      >
        <div className={styles.competitorHeader}>
          <h2 id="event-competitors-heading">Competitors</h2>

          {!closed && (
            <Button
              type="button"
              disabled={
                published ||
                saved.status !== "SETUP" ||
                !entries.data ||
                entries.isError
              }
              onClick={(click) => open("add", click.currentTarget)}
            >
              Add competitor
            </Button>
          )}
        </div>

        {closed && (
          <p className={styles.hint}>
            This tournament is closed, so event settings and competitors are
            read-only.
          </p>
        )}

        {!closed && saved.status !== "SETUP" && (
          <p className={styles.hint}>
            Competitors can be added while the event is in setup.
          </p>
        )}

        {!closed && published && (
          <p className={styles.hint}>
            Results have been posted, so competitors cannot be removed.
          </p>
        )}

        {entries.isPending && (
          <StatusMessage>Loading competitors…</StatusMessage>
        )}

        {entries.isError && (
          <Alert
            title="Unable to load event competitors."
            message={
              <Button variant="link" onClick={() => void entries.refetch()}>
                Try again
              </Button>
            }
          />
        )}

        {entries.data && (
          <p>
            <b>Total competitors: {entries.data.length}</b>
          </p>
        )}

        {entries.data?.length === 0 && (
          <StatusMessage>No competitors in this event yet.</StatusMessage>
        )}

        {!!entries.data?.length && (
          <div className={styles.roster}>
            <CommonList aria-label="Event competitors">
              {entries.data.map((entry) => (
                <CommonListItem
                  key={entry.eventEntryId}
                  title={`${entry.firstName} ${entry.lastName}`}
                  subtitle={`Entry #${entry.eventEntryId}`}
                  removeLabel="Remove"
                  removeDisabled={entriesLocked}
                  onRemove={
                    closed
                      ? undefined
                      : (click) => openRemove(entry, click.currentTarget)
                  }
                />
              ))}
            </CommonList>
          </div>
        )}
      </section>

      {(published || saved.resultState === "STALE") && (
        <PublishedResults
          tournamentId={tournamentId}
          eventId={eventId}
          locked={published}
        />
      )}

      {published && !closed && <UnpostScores event={saved} />}

      {!locked && action === "edit" && (
        <EditEventDialog
          {...dialogControls}
          event={saved}
          onUpdate={async (id, name, judgeCount) => {
            await cacheEvent(
              queryClient,
              await client.update(id, name, judgeCount),
            );

            finish("Event updated.");
          }}
        />
      )}

      {!locked && action === "add" && entries.data && (
        <AddEventCompetitorDialog
          {...dialogControls}
          event={saved}
          entries={entries.data}
          onSuccess={() => finish("Competitor added.")}
        />
      )}

      {!closed && action === "remove" && removing && (
        <RemoveEventCompetitorDialog
          {...dialogControls}
          locked={entriesLocked}
          competitorName={`${removing.firstName} ${removing.lastName}`}
          eventName={saved.name}
          onRemove={() => removeEntry(removing)}
        />
      )}

      {!locked && action === "ring" && (
        <AssignEventRingDialog
          {...dialogControls}
          event={saved}
          onSuccess={() => finish("Event ring updated.")}
        />
      )}
    </section>
  );
}
