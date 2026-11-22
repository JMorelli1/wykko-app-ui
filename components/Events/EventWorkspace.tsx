"use client";

import { DisplayCard } from "@/components/DisplayCard/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid/DisplayCardGrid";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { StatusMessage } from "@/components/ui/status-message";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PageContentHeader } from "../PageContentHeader";
import styles from "./EventWorkspace.module.css";

type EventDestination = "details" | "edit" | "delete";
type ActionOrigin = "list" | "details";

type View =
  | { mode: "list" | "create" }
  | { mode: "opening"; id: number; destination: EventDestination }
  | { mode: "details"; event: SavedEvent }
  | { mode: "edit" | "delete"; event: SavedEvent; returnTo: ActionOrigin };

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
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState<{ title: string; message: string }>();
  const [pending, setPending] = useState(false);
  const requestInProgress = useRef(false);

  useEffect(() => {
    let active = true;
    client.list().then(
      (saved) => {
        if (active) setEvents(saved);
      },
      (failure: unknown) => {
        if (active && !redirectIfSignedOut(failure))
          setError(
            eventNotice(failure, "Unable to load events.", "Tournament"),
          );
      },
    );
    return () => {
      active = false;
    };
  }, [client, attempt]);

  function show(next: View) {
    setError(undefined);
    setNameError("");
    setView(next);
  }

  function openEdit(event: SavedEvent, returnTo: ActionOrigin) {
    setName(event.name);
    show({ mode: "edit", event, returnTo });
  }

  function closeAction(event: SavedEvent, returnTo: ActionOrigin) {
    show(returnTo === "list" ? { mode: "list" } : { mode: "details", event });
  }

  async function open(id: number, destination: EventDestination) {
    show({ mode: "opening", id, destination });
    try {
      const saved = await client.get(id);
      setEvents((current) =>
        current?.map((event) => (event.eventId === id ? saved : event)),
      );
      if (destination === "edit") openEdit(saved, "list");
      else if (destination === "delete")
        show({ mode: "delete", event: saved, returnTo: "list" });
      else show({ mode: "details", event: saved });
    } catch (failure) {
      if (!redirectIfSignedOut(failure))
        setError(eventNotice(failure, "Unable to open event."));
    }
  }

  async function mutate(action: () => Promise<void>, failureTitle: string) {
    if (requestInProgress.current) return;
    requestInProgress.current = true;
    setPending(true);
    setError(undefined);
    setNameError("");
    try {
      await action();
    } catch (failure) {
      if (!redirectIfSignedOut(failure)) {
        const notice = eventNotice(failure, failureTitle);
        const field =
          failure instanceof ApiError
            ? failure.fields.find((issue) => issue.field === "name")
            : undefined;
        if (field) setNameError(field.message);
        setError(notice);
      }
    } finally {
      requestInProgress.current = false;
      setPending(false);
    }
  }

  function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (
      requestInProgress.current ||
      (view.mode !== "edit" && view.mode !== "create")
    )
      return;
    const value = name.trim();
    if (!value) {
      setNameError("Enter an event name.");
      return;
    }
    if (view.mode === "edit" && value === view.event.name) {
      closeAction(view.event, view.returnTo);
      return;
    }
    const eventId = view.mode === "edit" ? view.event.eventId : undefined;
    void mutate(async () => {
      const saved =
        eventId === undefined
          ? await client.create(value)
          : await client.rename(eventId, value);
      setEvents((current = []) =>
        eventId === undefined
          ? [...current, saved]
          : current.map((event) => (event.eventId === eventId ? saved : event)),
      );
      if (eventId === undefined) {
        void queryClient.invalidateQueries({
          queryKey: tournamentKeys.events(tournamentId),
          exact: true,
        });
      }
      show({ mode: "details", event: saved });
    }, "Unable to save event.");
  }

  function remove(eventId: number) {
    void mutate(async () => {
      await client.remove(eventId);
      setEvents((current) =>
        current?.filter((event) => event.eventId !== eventId),
      );
      void queryClient.invalidateQueries({
        queryKey: tournamentKeys.events(tournamentId),
        exact: true,
      });
      show({ mode: "list" });
    }, "Unable to delete event.");
  }

  return (
    <section className={styles.workspace} aria-labelledby="events-heading">
      <PageContentHeader
        title="Events"
        eyebrow="Tournament Setup"
        description="Manage event creation and view their current status in the tournament."
        actionBar={
          <Button
            style={{ width: "100%" }}
            onClick={() => {
              setName("");
              show({ mode: "create" });
            }}
          >
            Create event
          </Button>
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
                          aria-label={`Open ${event.name}`}
                          onClick={() => void open(event.eventId, "details")}
                        >
                          Open
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          aria-label={`Edit ${event.name}`}
                          onClick={() => void open(event.eventId, "edit")}
                        >
                          Edit Event
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          aria-label={`Delete ${event.name}`}
                          onClick={() => void open(event.eventId, "delete")}
                        >
                          Delete
                        </Button>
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
            <Button onClick={() => void open(view.id, view.destination)}>
              Try again
            </Button>
          </div>
        ) : (
          <StatusMessage>Loading event…</StatusMessage>
        ))}

      {view.mode === "details" && (
        <section className={styles.panel} aria-labelledby="event-heading">
          <h2 id="event-heading">{view.event.name}</h2>
          <p>Status: {statusBadges[view.event.status].label}</p>
          <div className={styles.actions}>
            <Button variant="outline" onClick={() => show({ mode: "list" })}>
              Back to events
            </Button>
            <Button onClick={() => openEdit(view.event, "details")}>
              Rename event
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                show({ mode: "delete", event: view.event, returnTo: "details" })
              }
            >
              Delete event
            </Button>
          </div>
        </section>
      )}

      {(view.mode === "create" || view.mode === "edit") && (
        <form
          className={styles.panel}
          onSubmit={save}
          noValidate
          aria-labelledby="event-form-heading"
          aria-busy={pending}
        >
          <h2 id="event-form-heading">
            {view.mode === "create" ? "Create event" : "Rename event"}
          </h2>
          <FormField
            id="event-name"
            label="Event name"
            value={name}
            required
            disabled={pending}
            error={nameError}
            onChange={(input) => {
              setName(input.target.value);
              setNameError("");
            }}
          />
          <div className={styles.actions}>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save event"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                if (view.mode === "edit")
                  closeAction(view.event, view.returnTo);
                else show({ mode: "list" });
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {view.mode === "delete" && (
        <section
          className={styles.panel}
          aria-labelledby="delete-heading"
          aria-busy={pending}
        >
          <h2 id="delete-heading">Delete {view.event.name}?</h2>
          <p>Events with entries or scores cannot be deleted.</p>
          <div className={styles.actions}>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => remove(view.event.eventId)}
            >
              {pending ? "Deleting…" : "Confirm deletion"}
            </Button>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => closeAction(view.event, view.returnTo)}
            >
              Cancel
            </Button>
          </div>
        </section>
      )}
    </section>
  );
}

function eventNotice(error: unknown, title: string, resource = "Event") {
  if (error instanceof ApiError) {
    if (error.code === "TOURNAMENT_NOT_FOUND") title = "Tournament not found.";
    else if (error.status === 404 || error.code === "INVALID_ID")
      title = `${resource} not found.`;
  }
  const detail = error instanceof ApiError ? error.serverMessage : undefined;
  return { title, message: detail || "Please try again." };
}
