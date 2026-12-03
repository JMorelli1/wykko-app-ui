import { createApiClient } from "@/lib/api/client";
import { eventKeys } from "@/lib/events/queries";
import { tournamentKeys } from "@/lib/tournaments/queries";
import {
    queryOptions,
    useMutation,
    useQuery,
    useQueryClient,
    useSuspenseQuery,
} from "@tanstack/react-query";
import { useState } from "react";
import { createCompetitorClient } from "./client";
import { rosterSchema, type CompetitorInput } from "./types";

export const competitorKeys = {
  list: (id: number) => [...tournamentKeys.detail(id), "competitors"] as const,
  detail: (id: number, registrationId: number) =>
    [...competitorKeys.list(id), registrationId] as const,
};
export const rosterOptions = (id: number) =>
  queryOptions({
    queryKey: competitorKeys.list(id),
    queryFn: () => createCompetitorClient().list(id),
  });

/** Competitors a scorekeeper may add to one event (tournament roster minus conflicts). */
export const eligibleCompetitorsOptions = (id: number, eventId: number) =>
  queryOptions({
    queryKey: [...eventKeys.detail(id, eventId), "eligible"] as const,
    queryFn: () =>
      createApiClient().request(
        `/api/tournaments/${id}/events/${eventId}/eligible-competitors`,
        rosterSchema,
      ),
    staleTime: 0,
  });

export function useCompetitors(id: number) {
  return useSuspenseQuery(rosterOptions(id));
}

export function useCompetitor(id: number, registrationId: number) {
  return useQuery({
    queryKey: competitorKeys.detail(id, registrationId),
    queryFn: () => createCompetitorClient().get(id, registrationId),
  });
}

export function useCompetitorMutations(id: number) {
  const client = useQueryClient();
  const [api] = useState(createCompetitorClient);
  const invalidate = () => {
    void client.invalidateQueries({ queryKey: competitorKeys.list(id) });
  };
  const create = useMutation({
    mutationFn: (input: CompetitorInput) => api.create(id, input),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({
      registrationId,
      input,
    }: {
      registrationId: number;
      input: CompetitorInput;
    }) => api.update(id, registrationId, input),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (registrationId: number) => api.remove(id, registrationId),
    onSuccess: invalidate,
  });
  return { create, update, remove };
}
