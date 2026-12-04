import { defaultTournament } from "@/lib/tournaments/default";
import { expect, test } from "vitest";

const t = (tournamentId: number, startTimestamp: string, status?: string) => ({
  tournamentId,
  startTimestamp,
  status,
});

test("prefers the active tournament over newer ones", () => {
  expect(
    defaultTournament([
      t(1, "2026-12-01T15:00:00Z", "SETUP"),
      t(2, "2026-04-11T14:00:00Z", "ACTIVE"),
      t(3, "2026-10-24T15:00:00Z", "CLOSED"),
    ])?.tournamentId,
  ).toBe(2);
});

test("falls back to the latest start whatever the list order", () => {
  expect(
    defaultTournament([
      t(1, "2026-04-11T14:00:00Z", "CLOSED"),
      t(2, "2026-12-01T15:00:00Z", "SETUP"),
      t(3, "2026-10-24T15:00:00Z", "CLOSED"),
    ])?.tournamentId,
  ).toBe(2);
});

test("compares instants, not text, and breaks a tie with the newest id", () => {
  expect(
    defaultTournament([
      t(4, "2026-10-24T10:00:00-05:00"),
      t(9, "2026-10-24T15:00:00Z"),
      t(6, "2026-10-24T14:00:00Z"),
    ])?.tournamentId,
  ).toBe(9);
});

test("has nothing to open when there are no tournaments", () => {
  expect(defaultTournament([])).toBeUndefined();
});
