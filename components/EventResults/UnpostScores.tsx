"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SavedEvent } from "@/lib/events/client";
import { cacheEvent } from "@/lib/events/queries";
import { createScoreClient } from "@/lib/scores/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";

export function UnpostScores({
  event,
  onSuccess,
}: {
  event: SavedEvent;
  onSuccess?: () => void;
}) {
  const queryClient = useQueryClient();
  const pending = useRef(false);
  const unpost = useMutation({
    mutationFn: (target: SavedEvent) =>
      createScoreClient(target.tournamentId, target.eventId).unpost(),
    onSuccess: async (_, target) => {
      onSuccess?.();
      await cacheEvent(queryClient, {
        ...target,
        status: "IN_PROGRESS",
        resultState: "STALE",
      });
    },
    onError: redirectIfSignedOut,
    onSettled: () => {
      pending.current = false;
    },
  });

  return (
    <>
      {unpost.isError && (
        <Alert
          title="Unable to un-post scores."
          message={
            unpost.error instanceof Error
              ? unpost.error.message
              : "Please try again."
          }
        />
      )}
      <Button
        variant="outline"
        disabled={unpost.isPending}
        onClick={() => {
          if (pending.current) return;
          pending.current = true;
          unpost.mutate(event);
        }}
      >
        {unpost.isPending ? "Un-posting…" : "Un-post"}
      </Button>
    </>
  );
}
