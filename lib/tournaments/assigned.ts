import { createApiClient } from "@/lib/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
const summary = z.object({
  tournamentId: z.number().int().positive(),
  name: z.string(),
  startTimestamp: z.iso.datetime({ offset: true }),
  status: z.string(),
});
export function assignedTournamentsOptions(accountId: string | number) {
  return queryOptions({
    queryKey: ["assigned-tournaments", accountId],
    queryFn: () =>
      createApiClient().request(
        "/api/me/assigned-tournaments",
        summary.array(),
      ),
  });
}
