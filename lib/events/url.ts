/** Scorekeeper link to their assigned events in a tournament. */
export const myEventsHref = (tournamentId: number) =>
  `/myevents?tournamentId=${tournamentId}`;

/** Scorekeeper link to score an assigned event. */
export const scoringHref = (tournamentId: number, eventId: number) =>
  `/myevents/${eventId}?tournamentId=${tournamentId}`;

/** Scorekeeper link to an assigned event's results. */
export const resultsHref = (tournamentId: number, eventId: number) =>
  `/myevents/${eventId}/results?tournamentId=${tournamentId}`;

/** Where the scoring and results screens link to, per role. */
export type EventLinks = {
  back: string;
  backLabel: string;
  /** Show the back link as an arrow only, with backLabel as its name. */
  iconBack?: boolean;
  scoring: string;
  results: string;
};

export const scorekeeperEventLinks = (
  tournamentId: number,
  eventId: number,
): EventLinks => ({
  back: myEventsHref(tournamentId),
  backLabel: "Back to My Events",
  scoring: scoringHref(tournamentId, eventId),
  results: resultsHref(tournamentId, eventId),
});

/** Admin score correction reuses the scorekeeper screens under /events. */
export const adminEventLinks = (
  tournamentId: number,
  eventId: number,
): EventLinks => ({
  back: `/events?tournamentId=${tournamentId}`,
  backLabel: "Back to events",
  iconBack: true,
  scoring: `/events/${eventId}/scoring?tournamentId=${tournamentId}`,
  results: `/events/${eventId}/results?tournamentId=${tournamentId}`,
});
