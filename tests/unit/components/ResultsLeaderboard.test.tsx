import { ResultsLeaderboard } from "@/components/EventResults";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

const person = (eventEntryId: number, firstName: string) => ({
  eventEntryId,
  registrationId: eventEntryId * 10,
  firstName,
  lastName: "Lee",
});

const scores = [
  [1, 1, 9.5],
  [2, 1, 9.0],
  [1, 2, 8.5],
  [2, 2, 9.25],
].map(([eventEntryId, judgeChairNumber, score]) => ({
  eventId: 41,
  eventEntryId,
  registrationId: eventEntryId * 10,
  judgeChairNumber,
  score,
}));

const results = (kimTotal: number) => ({
  eventId: 41,
  judgeCount: 2,
  standings: [
    {
      ...person(1, "Kim"),
      placementTotal: kimTotal,
      average: kimTotal / 2,
      place: 1,
    },
    { ...person(2, "Pat"), placementTotal: 18, average: 9, place: 1 },
  ],
});

test("judge scores show each raw score with the placement points it earned", () => {
  render(
    <ResultsLeaderboard results={results(18)} scores={scores} status="draft" />,
  );

  const judges = screen.getByText("Judge scores").parentElement!;
  const items = within(judges).getAllByRole("listitem");
  expect(items[0]).toHaveTextContent("Judge 19.510 pts");
  expect(items[1]).toHaveTextContent("Judge 28.58 pts");
  expect(judges).toHaveTextContent(
    "18 placement points ÷ 2 judges = 9 average",
  );
});

test("placement points are hidden when they don't match the calculated totals", () => {
  render(
    <ResultsLeaderboard results={results(3)} scores={scores} status="draft" />,
  );

  const judges = screen.getByText("Judge scores").parentElement!;
  expect(within(judges).getAllByRole("listitem")[0]).toHaveTextContent(
    "Judge 19.5",
  );
  expect(judges).not.toHaveTextContent("pts");
  expect(judges).not.toHaveTextContent("placement points");
});
