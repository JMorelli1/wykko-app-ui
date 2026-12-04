import { tournamentKeys } from "@/lib/tournaments/queries";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { createEventClient, type SavedEvent } from "./client";

export const eventKeys = {
  detail: (tournamentId: number, eventId: number) =>
    [...tournamentKeys.events(tournamentId), eventId] as const,
  entries: (tournamentId: number, eventId: number) =>
    [...eventKeys.detail(tournamentId, eventId), "entries"] as const,
};

export const eventOptions = (tournamentId: number, eventId: number) =>
  queryOptions({
    queryKey: eventKeys.detail(tournamentId, eventId),
    queryFn: () => createEventClient(tournamentId).get(eventId),
  });

export const eventEntriesOptions = (tournamentId: number, eventId: number) =>
  queryOptions({
    queryKey: eventKeys.entries(tournamentId, eventId),
    queryFn: () => createEventClient(tournamentId).listEntries(eventId),
  });

export async function cacheEvent(client: QueryClient, event: SavedEvent) {
  const listKey = tournamentKeys.events(event.tournamentId);
  const detailKey = eventKeys.detail(event.tournamentId, event.eventId);
  await Promise.all([
    client.cancelQueries({ queryKey: listKey, exact: true }),
    client.cancelQueries({ queryKey: detailKey, exact: true }),
  ]);
  client.setQueryData(detailKey, event);
  client.setQueryData<SavedEvent[]>(listKey, (events) => {
    if (!events) return;
    return events.some(({ eventId }) => eventId === event.eventId)
      ? events.map((row) =>
          row.eventId === event.eventId
            ? { ...event, entryCount: event.entryCount ?? row.entryCount }
            : row,
        )
      : [...events, event];
  });
}
