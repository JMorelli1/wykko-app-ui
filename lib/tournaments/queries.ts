import {
  queryOptions,
  useSuspenseQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { TournamentError } from "./errors";
import type { CreateTournamentRequest } from "./types";
import { createTournamentClient } from "./client";

export const tournamentKeys = {
  all: ["tournaments"] as const,
  list: ["tournaments", "list"] as const,
  detail: (id: number) => ["tournaments", id] as const,
  events: (id: number) => [...tournamentKeys.detail(id), "events"] as const,
  rings: (id: number) => [...tournamentKeys.detail(id), "rings"] as const,
};

export const tournamentListOptions = () =>
  queryOptions({
    queryKey: tournamentKeys.list,
    queryFn: () => createTournamentClient().list(),
  });

export const tournamentOptions = (id: number) =>
  queryOptions({
    queryKey: tournamentKeys.detail(id),
    queryFn: () => createTournamentClient().get(id),
  });

export const tournamentEventsOptions = (id: number) =>
  queryOptions({
    queryKey: tournamentKeys.events(id),
    queryFn: () => createTournamentClient().listEvents(id),
  });

export const tournamentRingsOptions = (id: number) =>
  queryOptions({
    queryKey: tournamentKeys.rings(id),
    queryFn: () => createTournamentClient().listRings(id),
  });

export function useTournaments() {
  return useSuspenseQuery(tournamentListOptions());
}

export function useTournament(id: number) {
  return useSuspenseQuery(tournamentOptions(id));
}

export function useCreateTournament() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTournamentRequest) => {
      const saved = await createTournamentClient().create(input);
      if (!Number.isSafeInteger(saved.tournamentId) || saved.tournamentId <= 0)
        throw new TournamentError("INVALID_RESPONSE");
      return saved;
    },
    onSuccess: () => {
      // Let Overview select the saved ID before resolving the tournament list again.
      void client.invalidateQueries({
        queryKey: tournamentKeys.list,
        refetchType: "none",
      });
    },
  });
}
