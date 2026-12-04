type Candidate = {
  tournamentId: number;
  startTimestamp: string;
  status?: string;
};

/**
 * The tournament to open when a link names none: the active tournament, or
 * if none is active, the one that starts latest (newest id breaks a tie).
 */
export function defaultTournament<T extends Candidate>(
  tournaments: readonly T[],
): T | undefined {
  const active = tournaments.find((t) => t.status === "ACTIVE");
  if (active) return active;
  const start = (t: T) => Date.parse(t.startTimestamp);
  return tournaments.reduce<T | undefined>(
    (latest, t) =>
      !latest ||
      start(t) > start(latest) ||
      (start(t) === start(latest) && t.tournamentId > latest.tournamentId)
        ? t
        : latest,
    undefined,
  );
}
