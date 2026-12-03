import { AssignedTournamentScope } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedTournamentScope";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
vi.mock("@/components/Session", () => ({
  useSession: () => ({
    account: {
      id: 4,
      firstName: null,
      lastName: null,
      email: "keeper@example.com",
      accountRole: "scorekeeper",
    },
  }),
}));
const navigation = vi.hoisted(() => ({
  replace: vi.fn(),
  params: new URLSearchParams(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.params,
}));
afterEach(() => vi.unstubAllGlobals());
function scope(query: string, requireTournamentId = false) {
  navigation.params = new URLSearchParams(query);
  const tournament = {
    tournamentId: 8,
    name: "Winter Cup",
    status: "CLOSED",
    startTimestamp: "2026-12-01T15:00:00Z",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json([tournament])),
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AssignedTournamentScope requireTournamentId={requireTournamentId}>
        {(id, { closed }) => (
          <p>
            {id}: {closed ? "Read-only results" : "Editable event"}
          </p>
        )}
      </AssignedTournamentScope>
    </QueryClientProvider>,
  );
}
test("opens a closed assignment read-only", async () => {
  scope("tournamentId=8");
  expect(await screen.findByText("8: Read-only results")).toBeVisible();
});
test("a link to an unassigned tournament does not open its event workspace", async () => {
  scope("tournamentId=9");
  expect(
    await screen.findByText("Tournament assignment unavailable."),
  ).toBeVisible();
  expect(screen.queryByText(/Editable event|Read-only results/)).toBeNull();
});
test.each([
  ["a malformed tournament id", "tournamentId=abc", false],
  ["a missing tournament id where one is required", "", true],
])("%s is an invalid link", (_name, query, required) => {
  scope(query, required);
  expect(screen.getByText("Invalid tournament link.")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Choose a tournament" }),
  ).toHaveAttribute("href", "/myevents");
});
test("without an id, the only assignment opens automatically", async () => {
  scope("");
  expect(await screen.findByText("Opening assigned tournament…")).toBeVisible();
  expect(navigation.replace).toHaveBeenCalledWith("/myevents?tournamentId=8");
});
