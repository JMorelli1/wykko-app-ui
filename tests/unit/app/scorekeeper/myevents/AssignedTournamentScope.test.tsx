import { AssignedTournamentScope } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedTournamentScope";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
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
afterEach(() => {
  vi.unstubAllGlobals();
  navigation.replace.mockReset();
});
const winter = {
  tournamentId: 8,
  name: "Winter Cup",
  status: "CLOSED",
  startTimestamp: "2026-12-01T15:00:00Z",
};
const spring = {
  tournamentId: 5,
  name: "Spring Open",
  status: "ACTIVE",
  startTimestamp: "2026-04-11T14:00:00Z",
};
const fall = {
  tournamentId: 6,
  name: "Fall Classic",
  status: "SETUP",
  startTimestamp: "2026-10-24T15:00:00Z",
};
function scope(
  query: string,
  requireTournamentId = false,
  assigned: object[] = [winter],
) {
  navigation.params = new URLSearchParams(query);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(assigned)),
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
  ).toHaveAttribute("href", "/myevents?choose=tournament");
});
test("without an id, the only assignment opens automatically", async () => {
  scope("");
  expect(await screen.findByText("Opening assigned tournament…")).toBeVisible();
  expect(navigation.replace).toHaveBeenCalledWith("/myevents?tournamentId=8");
});

test("without an id, the active assignment opens ahead of newer ones", async () => {
  scope("", false, [winter, fall, spring]);
  expect(await screen.findByText("Opening assigned tournament…")).toBeVisible();
  expect(navigation.replace).toHaveBeenCalledWith("/myevents?tournamentId=5");
});

test("without an id or an active assignment, the latest one opens", async () => {
  scope("", false, [fall, winter]);
  await waitFor(() =>
    expect(navigation.replace).toHaveBeenCalledWith("/myevents?tournamentId=8"),
  );
});

test("choosing a tournament lists every assignment without opening one", async () => {
  scope("choose=tournament", false, [winter, spring]);
  expect(
    await screen.findByRole("heading", { name: "My tournaments" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: /Spring Open/ })).toHaveAttribute(
    "href",
    "/myevents?tournamentId=5",
  );
  expect(navigation.replace).not.toHaveBeenCalled();
});

test("the event workspace has no Switch tournament link; it lives in the account menu", async () => {
  scope("tournamentId=8", false, [winter, spring]);
  expect(await screen.findByText("8: Read-only results")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Switch tournament" })).toBeNull();
});
