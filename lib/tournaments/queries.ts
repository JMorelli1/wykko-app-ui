import { ApiError } from "@/lib/api/errors";
import { createEventClient } from "@/lib/events/client";
import {
    queryOptions,
    useMutation,
    useQueryClient,
    useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import { createTournamentClient } from "./client";
import type {
    CreateTournamentRequest,
    Ring,
    RingInput,
    Tournament,
} from "./types";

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
    queryFn: () => createEventClient(id).list(),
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

export function useSaveRing(id: number) {
  const client = useQueryClient();
  const [api] = useState(createTournamentClient);
  const queryKey = tournamentKeys.rings(id);
  return useMutation({
    mutationFn: ({ input, ringId }: { input: RingInput; ringId?: number }) =>
      api.saveRing(id, input, ringId),
    onSuccess: async (saved) => {
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData<Ring[]>(queryKey, (rings) => {
        if (!rings) return undefined;
        return rings.some((ring) => ring.ringId === saved.ringId)
          ? rings.map((ring) => (ring.ringId === saved.ringId ? saved : ring))
          : [...rings, saved];
      });
      void client.invalidateQueries({ queryKey, exact: true });
    },
  });
}

export function useDeleteRing(id: number) {
  const client = useQueryClient();
  const [api] = useState(createTournamentClient);
  const queryKey = tournamentKeys.rings(id);
  return useMutation({
    mutationFn: (ringId: number) => api.deleteRing(id, ringId),
    onSuccess: async (_, ringId) => {
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData<Ring[]>(queryKey, (rings) =>
        rings?.filter((ring) => ring.ringId !== ringId),
      );
      void client.invalidateQueries({ queryKey, exact: true });
    },
  });
}

export function useCreateTournament() {
  const client = useQueryClient();
  const [api] = useState(createTournamentClient);
  return useMutation({
    mutationFn: async (input: CreateTournamentRequest) => {
      const saved = await api.create(input);
      if (!Number.isSafeInteger(saved.tournamentId) || saved.tournamentId <= 0)
        throw new ApiError("INVALID_RESPONSE");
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

export function useCloseTournament(id: number) {
  const client = useQueryClient();
  const [api] = useState(createTournamentClient);
  return useMutation({
    mutationFn: () => api.close(id),
    onSuccess: async (closed) => {
      const detailKey = tournamentKeys.detail(id);
      await Promise.all([
        client.cancelQueries({ queryKey: detailKey, exact: true }),
        client.cancelQueries({ queryKey: tournamentKeys.list, exact: true }),
      ]);
      client.setQueryData<Tournament>(detailKey, closed);
      client.setQueryData<Tournament[]>(tournamentKeys.list, (tournaments) =>
        tournaments?.map((tournament) =>
          tournament.tournamentId === closed.tournamentId ? closed : tournament,
        ),
      );
      void client.invalidateQueries({ queryKey: detailKey, exact: true });
      void client.invalidateQueries({
        queryKey: tournamentKeys.list,
        exact: true,
      });
    },
  });
}
