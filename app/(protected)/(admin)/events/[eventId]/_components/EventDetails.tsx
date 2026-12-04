"use client";

import { AddEventCompetitorDialog } from "@/components/AddEventCompetitorDialog";
import { CommonList, CommonListItem } from "@/components/CommonList";
import { PublishedResults } from "@/components/EventResults";
import { EventSelectionDialog } from "@/components/EventSelectionDialog";
import { PageContentHeader } from "@/components/PageContentHeader";
import { RemoveEventCompetitorDialog } from "@/components/RemoveEventCompetitorDialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type EventEntry } from "@/lib/events/client";
import { eventNotice } from "@/lib/events/notice";
import {
  cacheEvent,
  eventEntriesOptions,
  eventOptions,
} from "@/lib/events/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys, useTournament } from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { scorekeeperName } from "@/lib/users/client";
import { scorekeepersOptions } from "@/lib/users/queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditEventDialog } from "../../_components/EventDialogs";
import { AssignEventRingDialog } from "./AssignEventRingDialog";
import styles from "./EventDetails.module.css";

type Action = "edit" | "add" | "ring" | "remove" | "scorekeeper";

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

  const scorekeepers = useQuery(scorekeepersOptions());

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

  async function assignScorekeeper(scorekeeperId: number | null) {
    const updated = await client.assignScorekeeper(eventId, scorekeeperId);
    await cacheEvent(queryClient, updated);
    finish("Scorekeeper assignment updated.");
  }

  const back = (
    <LinkButton
      aria-label="Back to events"
      variant="outline"
      size="icon"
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
              missing
                ? "Return to Events and choose an available event."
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
      </>
    );
  }

  const published = saved.resultState === "PUBLISHED";
  const locked = published || closed;
  const entriesLocked = locked || saved.status === "FINISHED";
  const ringAction = saved.ring == null ? "Assign" : "Update";
  const assignedScorekeeper = scorekeepers.data?.find(
    ({ id }) => id === saved.scorekeeperId,
  );
  const scorekeeperAction = saved.scorekeeperId == null ? "Assign" : "Update";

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
              disabled={entriesLocked}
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
          action={
            <Button variant="link" onClick={() => void event.refetch()}>
              Try again
            </Button>
          }
        />
      )}

      <Alert tone="success" message={notice} />

      {!published && !closed && (
        <>
          <dl className={styles.summary}>
            <div>
              <dt>Assigned Ring</dt>

              <dd>
                <span>{saved.ring?.name ?? "Unassigned"}</span>

                {!closed && (
                  <Button
                    className={styles.actionControl}
                    aria-label={`${ringAction} ring`}
                    variant="outline"
                    size="xs"
                    disabled={entriesLocked}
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
                <span>
                  {assignedScorekeeper
                    ? scorekeeperName(assignedScorekeeper)
                    : saved.scorekeeperId == null
                      ? "Unassigned"
                      : `Scorekeeper #${saved.scorekeeperId}`}
                </span>
                {!closed && (
                  <Button
                    className={styles.actionControl}
                    aria-label={`${scorekeeperAction} scorekeeper`}
                    variant="outline"
                    size="xs"
                    disabled={published}
                    onClick={(click) =>
                      open("scorekeeper", click.currentTarget)
                    }
                  >
                    {scorekeeperAction}
                  </Button>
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
                  Add competitors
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
              <Alert tone="loading" message="Loading competitors…" />
            )}

            {entries.isError && (
              <Alert
                title={
                  entries.data
                    ? "Could not refresh event competitors."
                    : "Unable to load event competitors."
                }
                action={
                  <Button variant="link" onClick={() => void entries.refetch()}>
                    Try again
                  </Button>
                }
              />
            )}
            {entries.isSuccess && entries.data.length === 0 && (
              <Alert tone="empty" message="No competitors in this event yet." />
            )}

            {!!entries.data?.length && (
              <div>
                <CommonList
                  aria-label="Event competitors"
                  totalTitle="Total competitors"
                >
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
        </>
      )}

      {published && (
        <PublishedResults
          event={saved}
          canUnpost={false}
          className={styles.published}
        />
      )}

      {!entriesLocked && action === "edit" && (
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
          onSuccess={(count) =>
            finish(
              count === 1
                ? "1 competitor added."
                : `${count} competitors added.`,
            )
          }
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

      {!entriesLocked && action === "ring" && (
        <AssignEventRingDialog
          {...dialogControls}
          event={saved}
          onSuccess={() => finish("Event ring updated.")}
        />
      )}

      {!locked && action === "scorekeeper" && (
        <EventSelectionDialog
          {...dialogControls}
          title={`${scorekeeperAction} scorekeeper`}
          saveLabel="Update"
          eventName={saved.name}
          label="Scorekeeper"
          mode="single"
          options={(scorekeepers.data ?? [])
            .filter(({ id }) => id !== saved.scorekeeperId)
            .map((scorekeeper) => ({
              id: scorekeeper.id,
              label: scorekeeperName(scorekeeper),
            }))}
          empty="No scorekeepers available."
          loading={scorekeepers.isPending}
          loadError={scorekeepers.error}
          onRetry={() => void scorekeepers.refetch()}
          onSave={([id]) => assignScorekeeper(id)}
          onUnassign={
            saved.scorekeeperId == null
              ? undefined
              : () => assignScorekeeper(null)
          }
        />
      )}
    </section>
  );
}
