"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { DisplayCard } from "@/components/DisplayCard/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid/DisplayCardGrid";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { StatusMessage } from "@/components/ui/status-message";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { cacheEvent, eventKeys } from "@/lib/events/queries";
import { isNotFound, redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  tournamentEventsOptions,
  tournamentKeys,
  tournamentOptions,
} from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import styles from "../page.module.css";
import {
  CreateEventDialog,
  DeleteEventDialog,
  EditEventDialog,
} from "./EventDialogs";
import { eventNotice } from "./eventNotice";

type EventAction =
  | { mode: "create" }
  | { mode: "edit" | "delete"; event: SavedEvent };

const statusBadges = {
  SETUP: { label: "Setup", variant: "inactive" },
  IN_PROGRESS: { label: "In progress", variant: "info" },
  FINISHED: { label: "Finished", variant: "success" },
} as const;

export function EventsList({ tournamentId }: { tournamentId: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const tournament = useQuery({
    ...tournamentOptions(tournamentId),
    enabled: false,
  });
  const closed = isTournamentClosed(tournament.data);
  const events = useQuery(tournamentEventsOptions(tournamentId));
  const [action, setAction] = useState<EventAction>();
  const actionTrigger = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const focusTarget = useRef<"trigger" | "create">("trigger");

  useEffect(() => {
    redirectIfSignedOut(events.error);
  }, [events.error]);

  function detailsHref(eventId: number) {
    return `/events/${eventId}?tournamentId=${tournamentId}`;
  }

  function openAction(next: EventAction, trigger: HTMLButtonElement) {
    actionTrigger.current = trigger;
    focusTarget.current = "trigger";
    setAction(next);
  }

  const finalFocus = useCallback(() => {
    if (focusTarget.current === "create") return createButton.current ?? false;
    return actionTrigger.current?.isConnected ? actionTrigger.current : false;
  }, []);

  const refreshEvent = useCallback(
    (event: SavedEvent) => void cacheEvent(queryClient, event),
    [queryClient],
  );

  async function openSavedEvent(saved: SavedEvent) {
    await cacheEvent(queryClient, saved);
    const queryKey = tournamentKeys.events(tournamentId);
    void queryClient.invalidateQueries({
      queryKey,
      exact: true,
      refetchType: queryClient.getQueryData(queryKey) ? "none" : "active",
    });
    if (!workspace.current?.isConnected) return;
    setAction(undefined);
    router.push(detailsHref(saved.eventId));
  }

  async function remove(eventId: number) {
    await client.remove(eventId);
    const queryKey = tournamentKeys.events(tournamentId);
    await queryClient.cancelQueries({ queryKey, exact: true });
    queryClient.setQueryData<SavedEvent[]>(queryKey, (rows) =>
      rows?.filter((row) => row.eventId !== eventId),
    );
    queryClient.removeQueries({
      queryKey: eventKeys.detail(tournamentId, eventId),
    });
    focusTarget.current = "create";
    setAction(undefined);
  }

  const controls = { onClose: () => setAction(undefined), finalFocus };
  const savedEventDialogProps = {
    ...controls,
    loadEvent: client.get,
    onRefresh: refreshEvent,
  };
  const tournamentMissing = isNotFound(events.error);
  const listError = events.isError
    ? eventNotice(events.error, "Unable to load events.", "Tournament")
    : undefined;

  return (
    <section
      ref={workspace}
      className={styles.workspace}
      aria-labelledby="events-heading"
    >
      <PageContentHeader
        title="Events"
        titleId="events-heading"
        eyebrow={closed ? "Tournament Closed" : "Tournament Setup"}
        description={
          closed
            ? "This tournament is closed. Events and published results remain viewable."
            : "Manage event creation and view their current status in the tournament."
        }
        actionBar={
          !tournamentMissing &&
          !closed && (
            <Button
              ref={createButton}
              onClick={(click) =>
                openAction({ mode: "create" }, click.currentTarget)
              }
            >
              Create event
            </Button>
          )
        }
      />
      {listError && (
        <Alert
          title={listError.title}
          message={
            <>
              {listError.message}{" "}
              <Button variant="link" onClick={() => void events.refetch()}>
                Try again
              </Button>
            </>
          }
        />
      )}
      {events.isPending && <StatusMessage>Loading events…</StatusMessage>}
      {events.data?.length === 0 && (
        <StatusMessage>No events yet.</StatusMessage>
      )}
      {!tournamentMissing && !!events.data?.length && (
        <DisplayCardGrid>
          {events.data.map((event) => (
            <DisplayCard
              key={event.eventId}
              title={event.name}
              badge={statusBadges[event.status]}
              fields={[
                {
                  id: "ring",
                  label: "Current Ring",
                  value: event.ring?.name ?? "Not assigned",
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
                  <LinkButton
                    variant="outline"
                    href={detailsHref(event.eventId)}
                    aria-label={`Open ${event.name}`}
                  >
                    Open
                  </LinkButton>
                  {!closed && (
                    <div className={styles.splitButtons}>
                      <Button
                        type="button"
                        variant="secondary"
                        aria-label={`Edit ${event.name}`}
                        disabled={event.resultState === "PUBLISHED"}
                        onClick={(click) =>
                          openAction(
                            { mode: "edit", event },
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
                        disabled={event.resultState === "PUBLISHED"}
                        onClick={(click) =>
                          openAction(
                            { mode: "delete", event },
                            click.currentTarget,
                          )
                        }
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </>
              }
            />
          ))}
        </DisplayCardGrid>
      )}
      {!tournamentMissing && !closed && action?.mode === "create" && (
        <CreateEventDialog
          {...controls}
          onCreate={async (name, judgeCount) =>
            openSavedEvent(await client.create(name, judgeCount))
          }
        />
      )}
      {!tournamentMissing && !closed && action?.mode === "edit" && (
        <EditEventDialog
          {...savedEventDialogProps}
          event={action.event}
          onUpdate={async (id, name, judgeCount) =>
            openSavedEvent(await client.update(id, name, judgeCount))
          }
        />
      )}
      {!tournamentMissing && !closed && action?.mode === "delete" && (
        <DeleteEventDialog
          {...savedEventDialogProps}
          event={action.event}
          onDelete={remove}
        />
      )}
    </section>
  );
}
