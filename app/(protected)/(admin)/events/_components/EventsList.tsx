"use client";

import { AssignmentFlag } from "@/components/AssignmentFlag";
import { DisplayCard } from "@/components/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkButton } from "@/components/ui/link-button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { eventNotice } from "@/lib/events/notice";
import { cacheEvent, eventKeys } from "@/lib/events/queries";
import { adminEventLinks } from "@/lib/events/url";
import {
  eventStage,
  eventStageBadges,
  eventStages,
  parseEventStage,
  type EventStage,
} from "@/lib/events/status";
import { isNotFound, redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  tournamentEventsOptions,
  tournamentKeys,
  tournamentOptions,
} from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { tournamentHref } from "@/lib/tournaments/url";
import { scorekeeperName } from "@/lib/users/client";
import { scorekeepersOptions } from "@/lib/users/queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CreateEventDialog,
  DeleteEventDialog,
  EditEventDialog,
} from "./EventDialogs";
import styles from "./EventsList.module.css";

type EventAction =
  { mode: "create" } | { mode: "edit" | "delete"; event: SavedEvent };

export function EventsList({ tournamentId }: { tournamentId: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const stage = parseEventStage(params);
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const tournament = useQuery({
    ...tournamentOptions(tournamentId),
    enabled: false,
  });
  const closed = isTournamentClosed(tournament.data);
  const events = useQuery(tournamentEventsOptions(tournamentId));
  const scorekeepers = useQuery({
    ...scorekeepersOptions(),
    enabled:
      events.data?.some((event) => event.scorekeeperId !== null) ?? false,
  });
  const scorekeeperNames = new Map(
    scorekeepers.data?.map((user) => [user.id, scorekeeperName(user)]),
  );
  const [action, setAction] = useState<EventAction>();
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const term = search.trim().toLowerCase();
  const stageCounts = new Map<EventStage, number>();
  for (const event of events.data ?? []) {
    const key = eventStage(event);
    stageCounts.set(key, (stageCounts.get(key) ?? 0) + 1);
  }
  const visibleEvents =
    events.data?.filter(
      (event) =>
        event.name.toLowerCase().includes(term) &&
        (stage === "all" || eventStage(event) === stage),
    ) ?? [];
  const actionTrigger = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const focusTarget = useRef<"trigger" | "create">("trigger");

  useEffect(() => {
    [events.error, scorekeepers.error].some(redirectIfSignedOut);
  }, [events.error, scorekeepers.error]);

  function filterBy(next: EventStage | "all") {
    const query = new URLSearchParams(params.toString());
    if (next === "all") query.delete("status");
    else query.set("status", next);
    router.replace(tournamentHref(pathname, query, tournamentId), {
      scroll: false,
    });
  }

  function detailsHref(eventId: number) {
    return `/events/${eventId}?tournamentId=${tournamentId}`;
  }

  function openAction(next: EventAction, trigger: HTMLButtonElement) {
    actionTrigger.current = trigger;
    focusTarget.current = "trigger";
    setNotice("");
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

  async function storeSavedEvent(saved: SavedEvent) {
    await cacheEvent(queryClient, saved);
    const queryKey = tournamentKeys.events(tournamentId);
    void queryClient.invalidateQueries({
      queryKey,
      exact: true,
      refetchType: queryClient.getQueryData(queryKey) ? "none" : "active",
    });
    return workspace.current?.isConnected ?? false;
  }

  async function openSavedEvent(saved: SavedEvent) {
    if (!(await storeSavedEvent(saved))) return;
    setAction(undefined);
    router.push(detailsHref(saved.eventId));
  }

  /** Stay on the list after creating, making sure the new event is shown. */
  async function showCreatedEvent(created: SavedEvent) {
    if (!(await storeSavedEvent(created))) return;
    if (stage !== "all" && eventStage(created) !== stage) filterBy("all");
    if (!created.name.toLowerCase().includes(term)) setSearch("");
    focusTarget.current = "create";
    setAction(undefined);
    setNotice(`Event "${created.name}" created.`);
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
    ? eventNotice(
        events.error,
        events.data ? "Could not refresh events." : "Unable to load events.",
        "Tournament",
      )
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
          !tournamentMissing && (
            <>
              {!closed && (
                <Button
                  ref={createButton}
                  onClick={(click) =>
                    openAction({ mode: "create" }, click.currentTarget)
                  }
                >
                  Create event
                </Button>
              )}
              <Input
                type="search"
                className={styles.searchBar}
                aria-label="Search events"
                placeholder="Search events"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div className={styles.filters}>
                <ToggleGroup
                  aria-label="Filter events by status"
                  size="sm"
                  spacing={0}
                  value={[stage]}
                  onValueChange={([next]) => {
                    // Pressing the active filter again would leave none pressed.
                    if (next) filterBy(next as EventStage | "all");
                  }}
                >
                  <ToggleGroupItem value="all">
                    All ({events.data?.length ?? 0})
                  </ToggleGroupItem>
                  {eventStages.map((key) => (
                    <ToggleGroupItem key={key} value={key}>
                      {eventStageBadges[key].label} ({stageCounts.get(key) ?? 0}
                      )
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </>
          )
        }
      />
      {listError && (
        <Alert
          title={listError.title}
          message={listError.message}
          action={
            <Button variant="link" onClick={() => void events.refetch()}>
              Try again
            </Button>
          }
        />
      )}
      <Alert tone="success" message={notice} />
      {events.isPending && <Alert tone="loading" message="Loading events…" />}
      {events.isSuccess && events.data.length === 0 && (
        <Alert tone="empty" message="No events yet." />
      )}
      {!tournamentMissing &&
        !!events.data?.length &&
        visibleEvents.length === 0 && (
          <Alert
            tone="empty"
            message={
              stage === "all"
                ? "No events match your search."
                : "No events match your search and status filter."
            }
            action={
              stage === "all" ? undefined : (
                <Button variant="link" onClick={() => filterBy("all")}>
                  Show all events
                </Button>
              )
            }
          />
        )}
      {!tournamentMissing && visibleEvents.length > 0 && (
        <DisplayCardGrid>
          {visibleEvents.map((event) => (
            <DisplayCard
              key={event.eventId}
              title={event.name}
              badge={eventStageBadges[eventStage(event)]}
              fields={[
                {
                  id: "ring",
                  label: "Ring",
                  value: <AssignmentFlag name={event.ring?.name ?? null} />,
                },
                {
                  id: "scorekeeper",
                  label: "Scorekeeper",
                  value: (
                    <AssignmentFlag
                      name={
                        event.scorekeeperId === null
                          ? null
                          : (scorekeeperNames.get(event.scorekeeperId) ??
                            `Scorekeeper #${event.scorekeeperId}`)
                      }
                    />
                  ),
                },
                {
                  id: "judges",
                  label: "Judge Positions",
                  value: event.judgeCount,
                },
                {
                  id: "competitors",
                  label: "Competitors Registered",
                  value: event.entryCount ?? "Unavailable",
                },
              ]}
              actions={
                <>
                  <LinkButton
                    variant="outline"
                    href={
                      event.resultState === "PUBLISHED"
                        ? adminEventLinks(tournamentId, event.eventId).results
                        : detailsHref(event.eventId)
                    }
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
            showCreatedEvent(await client.create(name, judgeCount))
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
