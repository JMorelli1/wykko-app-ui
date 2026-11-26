import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { type DialogControls } from "@/components/ConfiguredDialog";
import { ApiError } from "@/lib/api/errors";
import {
  createEventClient,
  type SavedEvent,
  type EventEntry,
} from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { rosterOptions } from "@/lib/competitors/queries";
import { eventEntriesOptions, eventOptions } from "@/lib/events/queries";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { EventSelectionDialog } from "./EventSelectionDialog";

export function AddEventCompetitorDialog({
  event: saved,
  entries,
  onSuccess,
  ...dialogControls
}: DialogControls & {
  event: SavedEvent;
  entries: EventEntry[];
  onSuccess: () => void;
}) {
  const { tournamentId, eventId } = saved;
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const roster = useQuery(rosterOptions(tournamentId));
  const entriesOptions = eventEntriesOptions(tournamentId, eventId);
  const entered = new Set(entries.map(({ registrationId }) => registrationId));
  useEffect(() => {
    redirectIfSignedOut(roster.error);
  }, [roster.error]);

  async function addCompetitor(registrationId: number) {
    let entry: EventEntry;
    try {
      entry = await client.addEntry(eventId, registrationId);
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.code === "DUPLICATE_EVENT_ENTRY")
          void queryClient.refetchQueries({
            queryKey: entriesOptions.queryKey,
            exact: true,
          });
        if (failure.code === "EVENT_ENTRY_LOCKED")
          void queryClient.refetchQueries({
            queryKey: eventOptions(tournamentId, eventId).queryKey,
            exact: true,
          });
        if (failure.code === "REGISTRATION_NOT_FOUND") void roster.refetch();
      }
      throw failure;
    }
    await queryClient.cancelQueries({
      queryKey: entriesOptions.queryKey,
      exact: true,
    });
    queryClient.setQueryData<EventEntry[]>(
      entriesOptions.queryKey,
      (current) =>
        current?.some(({ eventEntryId }) => eventEntryId === entry.eventEntryId)
          ? current
          : [...(current ?? []), entry],
    );
    const listKey = tournamentKeys.events(tournamentId);
    const detailKey = eventOptions(tournamentId, eventId).queryKey;
    for (const queryKey of [entriesOptions.queryKey, listKey, detailKey])
      void queryClient.invalidateQueries({ queryKey, exact: true });
    onSuccess();
  }

  return (
    <EventSelectionDialog
      {...dialogControls}
      title="Add competitor"
      eventName={saved.name}
      label="Competitor"
      options={(roster.data ?? [])
        .filter(
          (registration) =>
            saved.status === "SETUP" &&
            registration.tournamentId === tournamentId &&
            !entered.has(registration.registrationId),
        )
        .map(({ registrationId, firstName, lastName }) => ({
          id: registrationId,
          label: `${firstName} ${lastName} (#${registrationId})`,
        }))}
      empty={
        saved.status === "SETUP"
          ? "No eligible competitors in this tournament."
          : "This event is no longer in setup."
      }
      loading={roster.isPending}
      loadError={roster.error}
      onRetry={() => void roster.refetch()}
      onSave={addCompetitor}
    />
  );
}
