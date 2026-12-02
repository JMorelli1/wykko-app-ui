import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { type DialogControls } from "@/components/ConfiguredDialog";
import { ApiError } from "@/lib/api/errors";
import { createEventClient, type SavedEvent } from "@/lib/events/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { cacheEvent } from "@/lib/events/queries";
import {
  tournamentEventsOptions,
  tournamentRingsOptions,
} from "@/lib/tournaments/queries";
import { EventSelectionDialog } from "@/components/EventSelectionDialog/EventSelectionDialog";

export function AssignEventRingDialog({
  event: saved,
  onSuccess,
  ...dialogControls
}: DialogControls & { event: SavedEvent; onSuccess: () => void }) {
  const { tournamentId, eventId } = saved;
  const queryClient = useQueryClient();
  const [client] = useState(() => createEventClient(tournamentId));
  const rings = useQuery({
    ...tournamentRingsOptions(tournamentId),
    refetchOnMount: "always",
  });
  const events = useQuery({
    ...tournamentEventsOptions(tournamentId),
    refetchOnMount: "always",
  });
  const listedEvent = events.data?.find((row) => row.eventId === eventId);
  const currentRing = listedEvent ? listedEvent.ring : saved.ring;
  const assignedElsewhere = new Set(
    events.data
      ?.filter((row) => row.eventId !== eventId)
      .map(({ ring }) => ring?.ringId),
  );
  const ringAction = saved.ring ? "Change ring" : "Assign ring";
  useEffect(() => {
    [rings.error, events.error].some(redirectIfSignedOut);
  }, [rings.error, events.error]);

  async function refreshRingChoices() {
    await Promise.all([rings.refetch(), events.refetch()]);
  }

  async function assignRing(ringId: number) {
    try {
      await cacheEvent(queryClient, await client.assignRing(eventId, ringId));
    } catch (failure) {
      if (
        failure instanceof ApiError &&
        ["RING_ALREADY_ASSIGNED", "RING_NOT_FOUND"].includes(failure.code)
      )
        await refreshRingChoices();
      throw failure;
    }
    onSuccess();
  }

  return (
    <EventSelectionDialog
      {...dialogControls}
      title={ringAction}
      eventName={saved.name}
      label="Ring"
      mode="single"
      options={(rings.data ?? [])
        .filter(
          ({ ringId }) =>
            ringId !== currentRing?.ringId && !assignedElsewhere.has(ringId),
        )
        .map(({ ringId, name }) => ({ id: ringId, label: name }))}
      empty="No available rings in this tournament."
      loading={
        rings.isPending ||
        events.isPending ||
        rings.isFetching ||
        events.isFetching
      }
      loadError={rings.error ?? events.error}
      onRetry={() => void refreshRingChoices()}
      onSave={([ringId]) => assignRing(ringId)}
    />
  );
}
