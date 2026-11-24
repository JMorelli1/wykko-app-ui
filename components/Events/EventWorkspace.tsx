"use client";

import { DisplayCard } from "@/components/DisplayCard/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid/DisplayCardGrid";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { isNotFound, redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageContentHeader } from "../PageContentHeader";
import {
  CreateEventDialog,
  DeleteEventDialog,
  EditEventDialog,
} from "./EventDialogs";
import styles from "./EventWorkspace.module.css";
import { eventNotice } from "./eventNotice";

type View =
  | { mode: "list" }
  | { mode: "opening"; id: number }
  | { mode: "details"; event: SavedEvent; focusHeading?: boolean };

type EventAction =
  | { mode: "create" }
  | { mode: "edit" | "delete"; event: SavedEvent; refresh: boolean };

type DialogFocus = "trigger" | "create" | "details";

const statusBadges = {
  SETUP: { label: "Setup", variant: "inactive" },
  IN_PROGRESS: { label: "In progress", variant: "info" },
  FINISHED: { label: "Finished", variant: "success" },
} as const;

export default function EventWorkspace({
  tournamentId,
}: {
  tournamentId: number;
}) {
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const [events, setEvents] = useState<SavedEvent[]>();
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<View>({ mode: "list" });
  const [action, setAction] = useState<EventAction>();
  const [error, setError] = useState<{ title: string; message: string }>();
  const [tournamentMissing, setTournamentMissing] = useState(false);
  const actionTrigger = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const dialogFocus = useRef<DialogFocus | undefined>(undefined);
  const pendingOpen = useRef<Promise<SavedEvent> | undefined>(undefined);

  useEffect(() => {
    let active = true;
    client.list().then(
      (saved) => {
        if (!active) return;
        setTournamentMissing(false);
        const listedIds = new Set(saved.map(({ eventId }) => eventId));
        setEvents((current = []) => [
          ...saved,
          ...current.filter(({ eventId }) => !listedIds.has(eventId)),
        ]);
      },
      (failure: unknown) => {
        if (!active || redirectIfSignedOut(failure)) return;
        if (isNotFound(failure)) {
          setTournamentMissing(true);
          setAction(undefined);
        }
        setError(eventNotice(failure, "Unable to load events.", "Tournament"));
      },
    );
    return () => {
      active = false;
    };
  }, [client, attempt]);

  useEffect(() => {
    if (view.mode === "details" && view.focusHeading)
      detailsHeading.current?.focus();
  }, [view]);

  const updateEvent = useCallback((saved: SavedEvent) => {
    setEvents((current) =>
      current?.map((event) =>
        event.eventId === saved.eventId ? saved : event,
      ),
    );
  }, []);

  function show(next: View) {
    pendingOpen.current = undefined;
    setError(undefined);
    setView(next);
  }

  function openAction(next: EventAction, trigger: HTMLButtonElement) {
    actionTrigger.current = trigger;
    dialogFocus.current = undefined;
    setAction(next);
  }

  function closeAction(focus: DialogFocus = "trigger") {
    dialogFocus.current = focus;
    setAction(undefined);
  }

  const finalFocus = useCallback(() => {
    if (dialogFocus.current === "trigger" && actionTrigger.current?.isConnected)
      return actionTrigger.current;
    if (dialogFocus.current === "create") return createButton.current ?? false;
    return false;
  }, []);

  async function open(id: number) {
    show({ mode: "opening", id });
    const request = client.get(id);
    pendingOpen.current = request;
    try {
      const saved = await request;
      if (pendingOpen.current !== request) return;
      updateEvent(saved);
      show({ mode: "details", event: saved });
    } catch (failure) {
      if (pendingOpen.current === request && !redirectIfSignedOut(failure))
        setError(eventNotice(failure, "Unable to open event."));
    }
  }

  function showSavedEvent(saved: SavedEvent) {
    closeAction("details");
    show({ mode: "details", event: saved, focusHeading: true });
  }

  async function create(name: string, judgeCount: number) {
    const saved = await client.create(name, judgeCount);
    setEvents((current = []) =>
      current.some(({ eventId }) => eventId === saved.eventId)
        ? current.map((event) =>
            event.eventId === saved.eventId ? saved : event,
          )
        : [...current, saved],
    );
    void queryClient.invalidateQueries({
      queryKey: tournamentKeys.events(tournamentId),
      exact: true,
    });
    showSavedEvent(saved);
  }

  async function update(eventId: number, name: string, judgeCount: number) {
    const saved = await client.update(eventId, name, judgeCount);
    updateEvent(saved);
    showSavedEvent(saved);
  }

  async function remove(eventId: number) {
    await client.remove(eventId);
    setEvents((current) =>
      current?.filter((event) => event.eventId !== eventId),
    );
    void queryClient.invalidateQueries({
      queryKey: tournamentKeys.events(tournamentId),
      exact: true,
    });
    closeAction("create");
    show({ mode: "list" });
  }

  const dialogControls = {
    onClose: () => closeAction(),
    finalFocus,
  };
  const savedEventDialogProps = {
    ...dialogControls,
    loadEvent:
      action && action.mode !== "create" && action.refresh
        ? client.get
        : undefined,
    onRefresh: updateEvent,
  };

  return (
    <section className={styles.workspace} aria-labelledby="events-heading">
      <PageContentHeader
        title="Events"
        eyebrow="Tournament Setup"
        description="Manage event creation and view their current status in the tournament."
        actionBar={
          !tournamentMissing && (
            <Button
              ref={createButton}
              style={{ width: "100%" }}
              onClick={(click) =>
                openAction({ mode: "create" }, click.currentTarget)
              }
            >
              Create event
            </Button>
          )
        }
      />
      {error && <Alert {...error} />}
      {view.mode === "list" &&
        (events === undefined ? (
          error ? (
            <Button
              variant="outline"
              onClick={() => {
                setError(undefined);
                setAttempt((count) => count + 1);
              }}
            >
              Try again
            </Button>
          ) : (
            <StatusMessage>Loading events…</StatusMessage>
          )
        ) : (
          <>
            {events.length === 0 ? (
              <StatusMessage>No events yet.</StatusMessage>
            ) : (
              <DisplayCardGrid>
                {events.map((event) => (
                  <DisplayCard
                    key={event.eventId}
                    title={event.name}
                    badge={statusBadges[event.status]}
                    fields={[
                      {
                        id: "ring",
                        label: "Current Ring",
                        value: "Unavailable",
                      },
                      {
                        id: "competitors",
                        label: "Competitors Registered",
                        value: event.entryCount ?? "Unavailable",
                      },
                      {
                        id: "judges",
                        label: "Judge Positions",
                        value: event.judgeCount,
                      },
                    ]}
                    actions={
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          aria-label={`Open ${event.name}`}
                          onClick={() => void open(event.eventId)}
                        >
                          Open
                        </Button>
                        <div className={styles.splitButtons}>
                          <Button
                            type="button"
                            variant="secondary"
                            aria-label={`Edit ${event.name}`}
                            onClick={(click) =>
                              openAction(
                                { mode: "edit", event, refresh: true },
                                click.currentTarget,
                              )
                            }
                          >
                            Edit Event
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            aria-label={`Delete ${event.name}`}
                            onClick={(click) =>
                              openAction(
                                { mode: "delete", event, refresh: true },
                                click.currentTarget,
                              )
                            }
                          >
                            Delete
                          </Button>
                        </div>
                      </>
                    }
                  />
                ))}
              </DisplayCardGrid>
            )}
          </>
        ))}

      {view.mode === "opening" &&
        (error ? (
          <div className={styles.actions}>
            <Button variant="outline" onClick={() => show({ mode: "list" })}>
              Back to events
            </Button>
            <Button onClick={() => void open(view.id)}>Try again</Button>
          </div>
        ) : (
          <StatusMessage>Loading event…</StatusMessage>
        ))}

      {view.mode === "details" && (
        <section className={styles.panel} aria-labelledby="event-heading">
          <h2 id="event-heading" ref={detailsHeading} tabIndex={-1}>
            {view.event.name}
          </h2>
          <p>Status: {statusBadges[view.event.status].label}</p>
          <div className={styles.actions}>
            <Button variant="outline" onClick={() => show({ mode: "list" })}>
              Back to events
            </Button>
            <Button
              onClick={(click) =>
                openAction(
                  { mode: "edit", event: view.event, refresh: false },
                  click.currentTarget,
                )
              }
            >
              Rename event
            </Button>
            <Button
              variant="destructive"
              onClick={(click) =>
                openAction(
                  { mode: "delete", event: view.event, refresh: false },
                  click.currentTarget,
                )
              }
            >
              Delete event
            </Button>
          </div>
        </section>
      )}

      {action?.mode === "create" && (
        <CreateEventDialog {...dialogControls} onCreate={create} />
      )}
      {action?.mode === "edit" && (
        <EditEventDialog
          {...savedEventDialogProps}
          event={action.event}
          onUpdate={update}
        />
      )}
      {action?.mode === "delete" && (
        <DeleteEventDialog
          {...savedEventDialogProps}
          event={action.event}
          onDelete={remove}
        />
      )}
    </section>
  );
}
