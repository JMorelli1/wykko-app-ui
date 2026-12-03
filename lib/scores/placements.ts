import type { SavedScore } from "./client";

/*
 * Mirrors the API's StandingsCalculator: each judge awards 10/8/6/4 points to
 * their four highest raw scores. A judge can't give two competitors the same
 * score, so there are no ties within a judge.
 */
export const PLACEMENT_POINTS = [10, 8, 6, 4] as const;

export type JudgePlacement = {
  /** 1-based rank of this score among the judge's scores. */
  rank: number;
  points: number;
};

/** Placement per `${eventEntryId}-${judgeChairNumber}`. */
export function judgePlacements(
  scores: readonly SavedScore[],
  entryIds: ReadonlySet<number>,
  judgeCount: number,
) {
  const byChair = new Map<number, SavedScore[]>();
  for (const score of scores) {
    if (!entryIds.has(score.eventEntryId)) continue;
    if (score.judgeChairNumber > judgeCount) continue;
    const chair = byChair.get(score.judgeChairNumber) ?? [];
    chair.push(score);
    byChair.set(score.judgeChairNumber, chair);
  }

  const placements = new Map<string, JudgePlacement>();
  for (const chairScores of byChair.values()) {
    [...chairScores]
      .sort((a, b) => b.score - a.score)
      .forEach((score, index) =>
        placements.set(`${score.eventEntryId}-${score.judgeChairNumber}`, {
          rank: index + 1,
          points: PLACEMENT_POINTS[index] ?? 0,
        }),
      );
  }
  return placements;
}
