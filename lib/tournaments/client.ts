import { createApiClient } from "@/lib/api/client";
import {
  ringListSchema,
  ringSchema,
  tournamentListSchema,
  tournamentSchema,
  type CreateTournamentRequest,
  type PatchTournamentRequest,
  type RingInput,
} from "./types";

const base = "/api/tournaments";

export function createTournamentClient() {
  const api = createApiClient();

  return {
    list: () => api.request(base, tournamentListSchema),
    get: (id: string | number) =>
      api.request(
        `${base}/${encodeURIComponent(String(id))}`,
        tournamentSchema,
      ),
    listRings: (id: number) =>
      api.request(
        `${base}/${id}/rings`,
        ringListSchema.refine((rings) =>
          rings.every((ring) => ring.tournamentId === id),
        ),
      ),
    saveRing(id: number, input: RingInput, ringId?: number) {
      const collection = `${base}/${id}/rings` as const;
      const editing = ringId !== undefined;
      return api.request(
        editing ? `${collection}/${ringId}` : collection,
        ringSchema.refine(
          (ring) =>
            ring.tournamentId === id && (!editing || ring.ringId === ringId),
        ),
        { method: editing ? "PATCH" : "POST", json: input },
      );
    },
    deleteRing: (id: number, ringId: number) =>
      api.empty(`${base}/${id}/rings/${ringId}`, { method: "DELETE" }),
    create: (input: CreateTournamentRequest) =>
      api.request(base, tournamentSchema, { method: "POST", json: input }),
    edit: (id: number, input: PatchTournamentRequest) =>
      api.request(
        `${base}/${encodeURIComponent(String(id))}`,
        tournamentSchema.refine((tournament) => tournament.tournamentId === id),
        { method: "PATCH", json: input },
      ),
    activate: (id: number) =>
      api.request(
        `${base}/${encodeURIComponent(String(id))}/activate`,
        tournamentSchema.refine(
          (tournament) =>
            tournament.tournamentId === id && tournament.status === "ACTIVE",
        ),
        { method: "POST" },
      ),
    close: (id: number) =>
      api.request(
        `${base}/${encodeURIComponent(String(id))}/close`,
        tournamentSchema.refine(
          (tournament) =>
            tournament.tournamentId === id && tournament.status === "CLOSED",
        ),
        { method: "POST" },
      ),
  };
}
