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

/**
 * Draft standings from the calculate endpoint. Never stale on its own: Scoring
 * forces a fresh fetch before opening Review, and a saved score removes it.
 */
export const draftResultsOptions = (tournamentId: number, eventId: number) =>
  queryOptions({
    queryKey: [...scoreKeys.list(tournamentId, eventId), "draft"] as const,
    queryFn: () => createScoreClient(tournamentId, eventId).calculate(),
    staleTime: Infinity,
    retry: false,
  });
