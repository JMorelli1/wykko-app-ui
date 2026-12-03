/** Scorekeeper link to their assigned events in a tournament. */
export const myEventsHref = (tournamentId: number) =>
  `/myevents?tournamentId=${tournamentId}`;

/** Scorekeeper link to score an assigned event. */
export const scoringHref = (tournamentId: number, eventId: number) =>
  `/myevents/${eventId}?tournamentId=${tournamentId}`;

/** Scorekeeper link to an assigned event's results. */
export const resultsHref = (tournamentId: number, eventId: number) =>
  `/myevents/${eventId}/results?tournamentId=${tournamentId}`;
