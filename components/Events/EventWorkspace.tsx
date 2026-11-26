"use client";

import { ApiError } from "@/lib/api/errors";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";
import styles from "./EventWorkspace.module.css";
import { createUserClient, type UserAccount } from "@/lib/users/client";

type View =
  | { mode: "list" | "create" }
  | { mode: "opening"; id: number }
  | { mode: "details" | "edit" | "delete"; event: SavedEvent };

const statusLabels = {
  SETUP: "Setup",
  IN_PROGRESS: "In progress",
  FINISHED: "Finished",
};

export default function EventWorkspace({
  tournamentId,
}: {
  tournamentId: number;
}) {
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const [userClient] = useState(() => createUserClient());
 const [scorekeepers, setScorekeepers] = useState<UserAccount[]>();
 const [scorekeeperError, setScorekeeperError] = useState(false);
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
  useEffect(() => {
  let active = true;

  userClient.scorekeepers().then(
    (saved) => {
      if (active) {
        setScorekeepers(saved);
        setScorekeeperError(false);
      }
    },
    () => {
      if (active) setScorekeeperError(true);
    },
  );

  return () => {
    active = false;
  };
}, [userClient]);

  function show(next: View) {
    setError(undefined);
    setNameError("");
    setView(next);
  }

  async function open(id: number) {
    show({ mode: "opening", id });
    try {
      const saved = await client.get(id);
      setEvents((current) =>
        current?.map((event) => (event.eventId === id ? saved : event)),
      );
      show({ mode: "details", event: saved });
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
      show({ mode: "details", event: view.event });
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
      <LinkButton
        href={`/overview?tournamentId=${tournamentId}`}
        variant="link"
      >
        ← Back to Overview
      </LinkButton>
      <h1 id="events-heading">Tournament events</h1>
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
            <div>
              <Button
                onClick={() => {
                  setName("");
                  show({ mode: "create" });
                }}
              >
                Create event
              </Button>
            </div>
            {events.length === 0 ? (
              <StatusMessage>No events yet.</StatusMessage>
            ) : (
              <ul className={styles.events}>
                {events.map((event) => (
                  <li key={event.eventId} className={styles.row}>
                    <div>
                      <strong>{event.name}</strong>
                      <p>Status: {statusLabels[event.status]}</p>
                    </div>
                    <Button
                      variant="outline"
                      aria-label={`Open ${event.name}`}
                      onClick={() => void open(event.eventId)}
                    >
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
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
          <h2 id="event-heading">{view.event.name}</h2>
          <p>Status: {statusLabels[view.event.status]}</p>
          <div className={styles.assignment}>
  <label htmlFor="event-scorekeeper">Assigned scorekeeper</label>

  {scorekeeperError ? (
    <StatusMessage>Unable to load scorekeepers.</StatusMessage>
  ) : scorekeepers === undefined ? (
    <StatusMessage>Loading scorekeepers…</StatusMessage>
  ) : scorekeepers.length === 0 ? (
    <StatusMessage>No scorekeepers available.</StatusMessage>
  ) : (
    <select
      id="event-scorekeeper"
      value={view.event.scorekeeperId ?? ""}
      disabled
    >
      <option value="">Unassigned</option>

      {scorekeepers.map((scorekeeper) => (
        <option key={scorekeeper.id} value={scorekeeper.id}>
          {scorekeeper.firstName && scorekeeper.lastName
            ? `${scorekeeper.firstName} ${scorekeeper.lastName}`
            : scorekeeper.email}
        </option>
      ))}
    </select>
  )}
</div>
          <div className={styles.actions}>
            <Button variant="outline" onClick={() => show({ mode: "list" })}>
              Back to events
            </Button>
            <Button
              onClick={() => {
                setName(view.event.name);
                show({ mode: "edit", event: view.event });
              }}
            >
              Rename event
            </Button>
            <Button
              variant="destructive"
              onClick={() => show({ mode: "delete", event: view.event })}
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
              onClick={() =>
                show(
                  view.mode === "edit"
                    ? { mode: "details", event: view.event }
                    : { mode: "list" },
                )
              }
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
              onClick={() => show({ mode: "details", event: view.event })}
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
