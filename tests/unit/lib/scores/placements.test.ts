import { judgePlacements } from "@/lib/scores/placements";
import { expect, test } from "vitest";

const score = (
  eventEntryId: number,
  judgeChairNumber: number,
  value: number,
) => ({
  eventId: 41,
  eventEntryId,
  registrationId: eventEntryId * 10,
  judgeChairNumber,
  score: value,
});

test("each judge awards 10, 8, 6 and 4 points to their four highest scores", () => {
  const placements = judgePlacements(
    [
      score(1, 1, 9.1),
      score(2, 1, 9.5),
      score(3, 1, 8.2),
      score(4, 1, 7.75),
      score(5, 1, 8.9),
      score(1, 2, 9.9),
    ],
    new Set([1, 2, 3, 4, 5]),
    2,
  );

  expect(placements.get("2-1")).toEqual({ rank: 1, points: 10 });
  expect(placements.get("1-1")).toEqual({ rank: 2, points: 8 });
  expect(placements.get("5-1")).toEqual({ rank: 3, points: 6 });
  expect(placements.get("3-1")).toEqual({ rank: 4, points: 4 });
  expect(placements.get("4-1")).toEqual({ rank: 5, points: 0 });
  // Judges rank independently.
  expect(placements.get("1-2")).toEqual({ rank: 1, points: 10 });
});

test("scores for removed entries or extra judge chairs are ignored", () => {
  const placements = judgePlacements(
    [score(1, 1, 8), score(9, 1, 9.9), score(1, 4, 9)],
    new Set([1]),
    3,
  );

  expect(placements.get("1-1")).toEqual({ rank: 1, points: 10 });
  expect(placements.has("9-1")).toBe(false);
  expect(placements.has("1-4")).toBe(false);
});
