type EventProgress = {
  status: "SETUP" | "IN_PROGRESS" | "FINISHED";
  ring: unknown;
  scorekeeperId: number | null;
};

export const eventStatusBadges = {
  SETUP: { label: "Setup", variant: "inactive" },
  IN_PROGRESS: { label: "In progress", variant: "info" },
  FINISHED: { label: "Finished", variant: "success" },
} as const;

export const readyToStartBadge = {
  label: "Ready to start",
  variant: "success",
} as const;

/** The status admins see: a setup event with a ring and scorekeeper is ready to start. */
export const eventStage = (event: EventProgress) =>
  event.status === "SETUP"
    ? event.ring && event.scorekeeperId !== null
      ? "ready"
      : "setup"
    : event.status === "IN_PROGRESS"
      ? "in-progress"
      : "finished";

export type EventStage = ReturnType<typeof eventStage>;

export const eventStageBadges = {
  setup: eventStatusBadges.SETUP,
  ready: readyToStartBadge,
  "in-progress": eventStatusBadges.IN_PROGRESS,
  finished: eventStatusBadges.FINISHED,
} as const satisfies Record<EventStage, { label: string; variant: string }>;

/** Filter values in display order; also the `status` search parameter. */
export const eventStages = Object.keys(eventStageBadges) as EventStage[];

/** Read the events page `status` filter; anything unknown means all events. */
export function parseEventStage(
  params: Pick<URLSearchParams, "get">,
): EventStage | "all" {
  const value = params.get("status");
  return eventStages.find((stage) => stage === value) ?? "all";
}

// A finished event keeps its ring for the record but no longer occupies it.
export const holdsRing = ({ status }: { status: string }) =>
  status !== "FINISHED";
