import { eventKeys } from "@/lib/events/queries";
import { queryOptions } from "@tanstack/react-query";
import { createScoreClient } from "./client";

export const scoreKeys = {
  list: (tournamentId: number, eventId: number) =>
    [...eventKeys.detail(tournamentId, eventId), "scores"] as const,
};

export const scoreOptions = (tournamentId: number, eventId: number) =>
  queryOptions({
    queryKey: scoreKeys.list(tournamentId, eventId),
    queryFn: () => createScoreClient(tournamentId, eventId).list(),
  });

export const publishedResultsOptions = (
  tournamentId: number,
  eventId: number,
) =>
  queryOptions({
    queryKey: [...scoreKeys.list(tournamentId, eventId), "published"] as const,
    queryFn: () => createScoreClient(tournamentId, eventId).published(),
  });
