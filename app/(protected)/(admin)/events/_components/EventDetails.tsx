"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CommonList, CommonListItem } from "@/components/CommonList";
import { PublishedResults } from "@/components/EventResults/EventResults";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type EventEntry } from "@/lib/events/client";
import {
  cacheEvent,
  eventEntriesOptions,
  eventOptions,
} from "@/lib/events/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys, useTournament } from "@/lib/tournaments/queries";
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
    eyebrow: "Event Setup",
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
  const entriesLocked = published || saved.status === "FINISHED";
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
          <Button
            className={styles.primaryOutline}
            variant="outline"
            disabled={published}
            onClick={(click) => open("edit", click.currentTarget)}
          >
            Edit event
          </Button>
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

            <Button
              className={styles.ringControl}
              variant="outline"
              size="sm"
              disabled={published}
              onClick={(click) => open("ring", click.currentTarget)}
            >
              {ringAction}
            </Button>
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
              <Alert tone="loading" message="Loading scorekeepers…" />
            ) : scorekeepers.isError ? (
              <Alert tone="error" message="Unable to load scorekeepers." />
            ) : scorekeepers.data.length === 0 ? (
              <Alert tone="empty" message="No scorekeepers available." />
            ) : (
              <select
                aria-label="Assigned scorekeeper"
                disabled={published || assignment.isPending}
                value={saved.scorekeeperId ?? ""}
                onChange={(change) => {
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
        </div>

        {saved.status !== "SETUP" && (
          <p className={styles.hint}>
            Competitors can be added while the event is in setup.
          </p>
        )}

        {published && (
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
          <div className={styles.roster}>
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
                  onRemove={(click) => openRemove(entry, click.currentTarget)}
                />
              ))}
            </CommonList>
          </div>
        )}
      </section>

      {published && (
        <PublishedResults tournamentId={tournamentId} eventId={eventId} />
      )}

      {!published && action === "edit" && (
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

      {!published && action === "add" && entries.data && (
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

      {action === "remove" && removing && (
        <RemoveEventCompetitorDialog
          {...dialogControls}
          locked={entriesLocked}
          competitorName={`${removing.firstName} ${removing.lastName}`}
          eventName={saved.name}
          onRemove={() => removeEntry(removing)}
        />
      )}

      {!published && action === "ring" && (
        <AssignEventRingDialog
          {...dialogControls}
          event={saved}
          onSuccess={() => finish("Event ring updated.")}
        />
      )}
    </section>
  );
}
