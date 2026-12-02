import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { DialogControls } from "@/components/ConfiguredDialog";
import { EventSelectionDialog } from "@/components/EventSelectionDialog/EventSelectionDialog";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { cacheEvent, eventKeys } from "@/lib/events/queries";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";

export function AssignAvailableRingDialog({
  event,
  onSuccess,
  ...controls
}: DialogControls & { event: SavedEvent; onSuccess: () => void }) {
  const { tournamentId, eventId } = event;
  const client = createEventClient(tournamentId);
  const cache = useQueryClient();
  const rings = useQuery({
    queryKey: [...eventKeys.detail(tournamentId, eventId), "available-rings"],
    queryFn: () => client.listAvailableRings(eventId),
    refetchOnMount: "always",
  });

  useEffect(() => {
    redirectIfSignedOut(rings.error);
  }, [rings.error]);

  return (
    <EventSelectionDialog
      {...controls}
      title={event.ring ? "Move ring" : "Assign ring"}
      extraFeedback={
        event.ring ? "Current ring: " + event.ring.name : undefined
      }
      eventName={event.name}
      label="Ring"
      mode="single"
      options={(rings.data ?? []).map(({ ringId, name }) => ({
        id: ringId,
        label: name,
      }))}
      empty="No available rings in this tournament."
      loading={rings.isPending || rings.isFetching}
      loadError={rings.error}
      onRetry={() => void rings.refetch()}
      onSave={async ([ringId]) => {
        try {
          await cacheEvent(cache, await client.assignRing(eventId, ringId));
        } catch (error) {
          if (error instanceof ApiError) {
            if (
              ["RING_ALREADY_ASSIGNED", "RING_NOT_FOUND"].includes(error.code)
            ) {
              await rings.refetch();
            }
            if (
              ["EVENT_RING_LOCKED", "EVENT_NOT_FOUND", "FORBIDDEN"].includes(
                error.code,
              )
            ) {
              void cache.invalidateQueries({
                queryKey: tournamentKeys.events(tournamentId),
                exact: true,
              });
              await rings.refetch();
            }
          }
          throw error;
        }
        onSuccess();
      }}
    />
  );
}
