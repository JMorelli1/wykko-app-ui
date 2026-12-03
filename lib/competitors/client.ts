import { createApiClient } from "@/lib/api/client";
import {
    competitorSchema,
    rosterSchema,
    tournamentsSchema,
    type CompetitorInput,
} from "./types";

const collection = (tournamentId: number) =>
  `/api/tournaments/${tournamentId}/competitors` as const;
const item = (tournamentId: number, registrationId: number) =>
  `${collection(tournamentId)}/${registrationId}` as const;

export function createCompetitorClient() {
  const api = createApiClient();

  return {
    tournaments: () => api.request("/api/tournaments", tournamentsSchema),
    list: (tid: number) => api.request(collection(tid), rosterSchema),
    get: (tid: number, id: number) =>
      api.request(item(tid, id), competitorSchema),
    create: (tid: number, input: CompetitorInput) =>
      api.request(collection(tid), competitorSchema, {
        method: "POST",
        json: input,
      }),
    update: (tid: number, id: number, input: CompetitorInput) =>
      api.request(item(tid, id), competitorSchema, {
        method: "PATCH",
        json: input,
      }),
    remove: (tid: number, id: number) =>
      api.empty(item(tid, id), { method: "DELETE" }),
  };
}
