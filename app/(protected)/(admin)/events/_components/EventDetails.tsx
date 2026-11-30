"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { createUserClient } from "@/lib/users/client";
import styles from "../page.module.css";
import { AddEventCompetitorDialog } from "./AddEventCompetitorDialog";
import { AssignEventRingDialog } from "./AssignEventRingDialog";
import { RemoveEventCompetitorDialog } from "./RemoveEventCompetitorDialog";
import { EditEventDialog } from "./EventDialogs";
import { JudgePanel } from "./JudgePanel";
import { eventNotice } from "./eventNotice";

type Action = "edit" | "add" | "ring" | "remove";
type ActiveTab = "competitors" | "judges";
type Notice = { title: string; message: string };

function entryCode(id: number) {
  return `EN-${String(id).padStart(3, "0")}`;
}

function scoringLabel(status: "SETUP" | "IN_PROGRESS" | "FINISHED") {
  if (status === "SETUP") return "Not started";
  if (status === "IN_PROGRESS") return "In progress";
  return "Results posted";
}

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
  const [activeTab, setActiveTab] = useState<ActiveTab>("competitors");
  const [notice, setNotice] = useState<Notice>();
  const [removing, setRemoving] = useState<EventEntry>();
  const [ringTarget, setRingTarget] = useState<EventEntry>();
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
    onMutate: () => setNotice(undefined),
    onSuccess: async (updated) => {
      await cacheEvent(queryClient, updated);
      setNotice({
        title: "Assignment saved",
        message: "Scorekeeper assignment updated.",
      });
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
    if (hasEvent) heading.current?.focus();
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
    setNotice(undefined);
    setAction(next);
  }

  function openRemove(entry: EventEntry, button: HTMLButtonElement) {
    setRemoving(entry);
    open("remove", button);
  }

  function openRing(entry: EventEntry, button: HTMLButtonElement) {
    setRingTarget(entry);
    open("ring", button);
  }

  function openEventRing(button: HTMLButtonElement) {
    setRingTarget(undefined);
    open("ring", button);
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
      `${entry.firstName} ${entry.lastName} left ${saved?.name}. Their tournament registration remains, and event results need to be recalculated.`,
      "Competitor removed",
    );
  }

  function finish(message: string, title = "Changes saved") {
    setNotice({ title, message });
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

  const competitorCount = entries.data?.length ?? saved.entryCount ?? 0;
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
        description={`${tournament.name} · ${competitorCount} ${competitorCount === 1 ? "competitor" : "competitors"} · ${saved.judgeCount} judges`}
        actionBar={
          <Button
            className={styles.eventAction}
            variant="outline"
            onClick={(click) => open("edit", click.currentTarget)}
          >
            Edit event
          </Button>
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
      {notice && (
        <div className={styles.notice}>
          <Alert tone="success" title={notice.title} message={notice.message} />
        </div>
      )}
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

      <nav className={styles.eventTabs} aria-label="Event setup sections">
        <button
          type="button"
          className={styles.eventTab}
          aria-current={activeTab === "competitors" ? "page" : undefined}
          onClick={() => setActiveTab("competitors")}
        >
          Competitors &amp; rings
        </button>
        <button
          type="button"
          className={styles.eventTab}
          aria-current={activeTab === "judges" ? "page" : undefined}
          onClick={() => setActiveTab("judges")}
        >
          Judge panel
        </button>
      </nav>

      {activeTab === "competitors" ? (
        <section
          className={styles.competitors}
          aria-labelledby="event-competitors-heading"
        >
          <h2 id="event-competitors-heading" className="sr-only">
            Competitors and rings
          </h2>
          <p className={styles.hint}>
            Each competitor is shown with the ring assigned to this event.
          </p>
          <Button
            type="button"
            className={styles.addCompetitorButton}
            disabled={
              saved.status !== "SETUP" || !entries.data || entries.isError
            }
            onClick={(click) => open("add", click.currentTarget)}
          >
            Add competitor
          </Button>
          {saved.status !== "SETUP" && (
            <p className={styles.hint}>
              Competitors can be added while the event is in setup.
            </p>
          )}
          {saved.status === "FINISHED" && (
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
          {entries.data?.length === 0 && (
            <>
              <StatusMessage>No competitors in this event yet.</StatusMessage>
              <div className={styles.eventRingSummary}>
                <span>Event ring: {saved.ring?.name ?? "Not assigned"}</span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={(click) => openEventRing(click.currentTarget)}
                >
                  {saved.ring ? "Change ring" : "Assign ring"}
                </Button>
              </div>
            </>
          )}
          {!!entries.data?.length && (
            <div className={styles.entryCards}>
              {entries.data.map((entry) => (
                <article
                  className={styles.entryCard}
                  key={entry.eventEntryId}
                  aria-label={`${entry.firstName} ${entry.lastName}`}
                >
                  <div className={styles.entryCardHeading}>
                    <h2>
                      {entry.firstName} {entry.lastName}
                    </h2>
                    <span>{entryCode(entry.eventEntryId)}</span>
                  </div>
                  <div className={styles.entryMeta}>
                    <span>Ring: {saved.ring?.name ?? "Not assigned"}</span>
                    <span>Scoring: {scoringLabel(saved.status)}</span>
                  </div>
                  <div className={styles.entryActions}>
                    <Button
                      type="button"
                      className={styles.entryAction}
                      variant="outline"
                      onClick={(click) => openRing(entry, click.currentTarget)}
                    >
                      {saved.ring ? "Change ring" : "Assign ring"}
                    </Button>
                    <Button
                      type="button"
                      className={styles.removeAction}
                      variant="destructive"
                      disabled={saved.status === "FINISHED"}
                      aria-label={`Remove ${entry.firstName} ${entry.lastName}`}
                      onClick={(click) =>
                        openRemove(entry, click.currentTarget)
                      }
                    >
                      Remove
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <p className={styles.ringScopeNote}>
            Note: the current API assigns one ring to the whole event. A
            separate ring for each competitor needs a per-entry API update.
          </p>
          <details className={styles.scorekeeperDetails}>
            <summary>Scorekeeper assignment</summary>
            {scorekeepers.isPending ? (
              <StatusMessage>Loading scorekeepers…</StatusMessage>
            ) : scorekeepers.isError ? (
              <StatusMessage>Unable to load scorekeepers.</StatusMessage>
            ) : scorekeepers.data.length === 0 ? (
              <StatusMessage>No scorekeepers available.</StatusMessage>
            ) : (
              <label>
                Assigned scorekeeper
                <select
                  className={styles.select}
                  disabled={assignment.isPending}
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
              </label>
            )}
          </details>
        </section>
      ) : (
        <JudgePanel
          event={saved}
          finalFocus={finalFocus}
          onSave={async (judgeCount) => {
            await cacheEvent(
              queryClient,
              await client.update(saved.eventId, saved.name, judgeCount),
            );
            finish("Judge panel updated.", "Judge panel saved");
          }}
        />
      )}

      {action === "edit" && (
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
      {action === "add" && entries.data && (
        <AddEventCompetitorDialog
          {...dialogControls}
          event={saved}
          tournamentName={tournament.name}
          entries={entries.data}
          onSuccess={(addedCount) =>
            finish(
              `${addedCount} ${addedCount === 1 ? "competitor was" : "competitors were"} added to ${saved.name}.`,
              addedCount === 1 ? "Competitor added" : "Competitors added",
            )
          }
        />
      )}
      {action === "remove" && removing && (
        <RemoveEventCompetitorDialog
          {...dialogControls}
          entry={removing}
          eventName={saved.name}
          onRemove={() => removeEntry(removing)}
        />
      )}
      {action === "ring" && (
        <AssignEventRingDialog
          {...dialogControls}
          event={saved}
          entry={ringTarget}
          onSuccess={() =>
            finish("Event ring updated.", "Ring assignment saved")
          }
        />
      )}
    </section>
  );
}
