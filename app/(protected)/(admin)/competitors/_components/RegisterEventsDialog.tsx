import type { DialogControls } from "@/components/ConfiguredDialog";
import { EventSelectionDialog } from "@/components/EventSelectionDialog";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  tournamentEventsOptions,
  tournamentKeys,
} from "@/lib/tournaments/queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { EventsSelection } from "./CompetitorDialog.types";

function eventDetail({ ring, entryCount }: SavedEvent) {
  const place = ring?.name ?? "No ring";
  return entryCount === undefined ? place : `${place} · ${entryCount} entered`;
}

/**
 * Second registration step: enter a newly registered competitor in any
 * number of setup events. Entries are added one at a time; an entry that
 * already exists counts as done, so retrying after a failure is safe.
 */
export function RegisterEventsDialog({
  selection: { tournamentId, registrationId, competitorName },
  onDone,
  finalFocus,
}: Pick<DialogControls, "finalFocus"> & {
  selection: EventsSelection;
  onDone: (count: number) => void;
}) {
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const events = useQuery(tournamentEventsOptions(tournamentId));
  const [entered, setEntered] = useState<ReadonlySet<number>>(new Set());
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    redirectIfSignedOut(events.error);
  }, [events.error]);

  const setupEvents = (events.data ?? []).filter(
    ({ eventId, status }) =>
      status === "SETUP" && !entered.has(eventId) && !excluded.has(eventId),
  );
  const names = new Map(
    (events.data ?? []).map(({ eventId, name }) => [eventId, name]),
  );
  const options = setupEvents.map((event) => ({
    id: event.eventId,
    label: event.name,
    detail: eventDetail(event),
  }));

  async function register(eventIds: number[]) {
    const done = new Set<number>();
    const unavailable = new Set<number>();
    const remaining = new Set(eventIds);
    const problems: { id: number; message: string }[] = [];
    let signedOut: ApiError | undefined;

    for (const eventId of eventIds) {
      try {
        await client.addEntry(eventId, registrationId);
        done.add(eventId);
        remaining.delete(eventId);
      } catch (failure) {
        const error = failure instanceof ApiError ? failure : undefined;
        const code = error?.code;
        if (code === "UNAUTHENTICATED") {
          signedOut = error;
          break;
        }
        if (code === "DUPLICATE_EVENT_ENTRY") {
          done.add(eventId);
          remaining.delete(eventId);
          continue;
        }
        problems.push({
          id: eventId,
          message: error?.message ?? "Please try again.",
        });
        if (code === "EVENT_ENTRY_LOCKED" || code === "EVENT_NOT_FOUND") {
          unavailable.add(eventId);
          remaining.delete(eventId);
          continue;
        }
        // Registration missing, server or connection failure: stop here.
        break;
      }
    }

    const total = new Set([...entered, ...done]);
    if (done.size) setEntered(total);
    if (unavailable.size)
      setExcluded((current) => new Set([...current, ...unavailable]));
    if (done.size || unavailable.size)
      void queryClient.invalidateQueries({
        queryKey: tournamentKeys.events(tournamentId),
      });

    if (signedOut) {
      redirectIfSignedOut(signedOut);
      return;
    }
    if (problems.length === 0 && remaining.size === 0) {
      onDone(total.size);
      return;
    }

    const attempted = new Set(problems.map(({ id }) => id));
    return {
      remaining: [...remaining],
      title: done.size
        ? `Entered in ${done.size} of ${eventIds.length} events`
        : "Could not enter competitor in events",
      message: (
        <>
          <ul>
            {problems.map(({ id, message }) => (
              <li key={id}>
                {names.get(id) ?? `Event #${id}`}. {message}
              </li>
            ))}
          </ul>
          {[...remaining].some((id) => !attempted.has(id)) && (
            <p>Some selected events were not attempted.</p>
          )}
        </>
      ),
    };
  }

  return (
    <EventSelectionDialog
      title="Choose events"
      saveLabel="Register for events"
      cancelLabel={entered.size ? "Done" : "Skip"}
      eventName={`Step 2 of 2 · Enter ${competitorName} in events.`}
      label="Events"
      mode="multiple"
      searchLabel="Search events"
      options={options}
      empty={
        entered.size
          ? "No more events in setup."
          : "No events in setup. You can add this competitor to events later from each event's page."
      }
      loading={events.isPending}
      loadError={events.error}
      onRetry={() => void events.refetch()}
      onSave={register}
      onClose={() => onDone(entered.size)}
      finalFocus={finalFocus}
    />
  );
}
