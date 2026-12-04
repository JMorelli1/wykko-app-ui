import { CompetitorsPage } from "@/app/(protected)/(admin)/competitors/_components/CompetitorsPage";
import { EventDetails } from "@/app/(protected)/(admin)/events/[eventId]/_components/EventDetails";
import { EventsList } from "@/app/(protected)/(admin)/events/_components/EventsList";
import { OverviewWorkspace } from "@/app/(protected)/(admin)/overview/_components/OverviewWorkspace";
import { RingsPage } from "@/app/(protected)/(admin)/rings/_components/RingsPage";
import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/_components/AssignedEventDetails";
import { ApiError } from "@/lib/api/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";
import type { Tournament } from "@/lib/tournaments/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  close: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  listRings: vi.fn(),
  fetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
  replace: vi.fn(),
  params: new URLSearchParams("tournamentId=7"),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/overview",
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
  useSearchParams: () => mocks.params,
}));
vi.mock("@/components/Session", () => ({
  useSession: () => ({
    status: "ready",
    account: {
      accountRole: "admin",
      permissions: ["tournaments:manage", "tournaments:read"],
    },
  }),
}));
vi.mock("@/lib/tournaments/client", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/tournaments/client")>();
  return {
    createTournamentClient: () => ({
      ...original.createTournamentClient(),
      close: mocks.close,
      get: mocks.get,
      list: mocks.list,
      listRings: mocks.listRings,
    }),
  };
});
vi.mock("@/lib/tournaments/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "America/New_York",
}));

const openTournament: Tournament = {
  tournamentId: 7,
  name: "Pinecrest Fall Tournament",
  venue: "Pinecrest Community Center",
  startTimestamp: "2026-10-24T15:00:00Z",
  status: "ACTIVE",
};

const closedTournament: Tournament = {
  ...openTournament,
  status: "CLOSED",
};

const postedEvent = {
  eventId: 41,
  tournamentId: 7,
  name: "Traditional Forms",
  judgeCount: 3,
  entryCount: 1,
  ring: {
    ringId: 4,
    tournamentId: 7,
    name: "Ring 04",
    location: "Hall B",
  },
  status: "FINISHED" as const,
  resultState: "PUBLISHED" as const,
  scorekeeperId: 2,
};

const competitors = [
  {
    registrationId: 10,
    tournamentId: 7,
    firstName: "Alex",
    lastName: "Smith",
    email: null,
  },
];

const entries = [
  {
    eventEntryId: 1,
    eventId: 41,
    registrationId: 10,
    firstName: "Alex",
    lastName: "Smith",
  },
];

const publishedStandings = {
  eventId: 41,
  judgeCount: 3,
  standings: [
    {
      eventEntryId: 1,
      registrationId: 10,
      firstName: "Alex",
      lastName: "Smith",
      placementTotal: 3,
      average: 1,
      place: 1,
    },
  ],
};

const scorekeeperAccount = {
  id: 2,
  firstName: "Jordan",
  lastName: "Lee",
  email: "jordan@example.com",
  accountRole: "scorekeeper" as const,
  permissions: ["tournaments:read"],
  createdAt: "2026-10-01T12:00:00Z",
};

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function renderWithQuery(ui: ReactNode, client = makeClient()) {
  const view = render(
    <QueryClientProvider client={client}>
      <Suspense fallback={<p>Loading…</p>}>{ui}</Suspense>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

/** Close Tournament stays disabled until every event is known to be posted. */
async function findEnabledClose() {
  const button = await screen.findByRole("button", {
    name: "Close Tournament",
  });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.params = new URLSearchParams("tournamentId=7");
  mocks.list.mockResolvedValue([openTournament]);
  mocks.get.mockResolvedValue(openTournament);
  mocks.listRings.mockResolvedValue([postedEvent.ring]);
  mocks.fetch.mockImplementation(async (url) => {
    switch (url) {
      case "/api/tournaments/7/competitors":
        return Response.json(competitors);
      case "/api/tournaments/7/events":
        return Response.json([postedEvent]);
      case "/api/tournaments/7/events/41":
        return Response.json(postedEvent);
      case "/api/tournaments/7/events/41/entries":
        return Response.json(entries);
      case "/api/tournaments/7/events/41/scores":
        return Response.json([]);
      case "/api/tournaments/7/events/41/scores/published":
        return Response.json(publishedStandings);
      case "/api/users":
        return Response.json([scorekeeperAccount]);
      default:
        return Response.json([]);
    }
  });
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => vi.unstubAllGlobals());

describe("closing a tournament", () => {
  test("cancelling confirmation leaves the tournament open and sends no close request", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OverviewWorkspace />);

    const trigger = await findEnabledClose();
    await user.click(trigger);

    const dialog = within(
      screen.getByRole("dialog", { name: "Close tournament?" }),
    );
    expect(dialog.getByText(/permanent/i)).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.close).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Close Tournament" }),
    ).toBeVisible();
    expect(screen.queryByText(/^Closed$/)).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  test("confirmation closes a ready tournament once, shows the saved closed state, and survives refresh", async () => {
    let resolveClose!: (value: Tournament) => void;
    mocks.close.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveClose = resolve;
        }),
    );

    const { unmount } = renderWithQuery(<OverviewWorkspace />);
    const trigger = await findEnabledClose();
    fireEvent.click(trigger);

    const dialog = within(
      screen.getByRole("dialog", { name: "Close tournament?" }),
    );
    const confirm = dialog.getByRole("button", { name: "Close tournament" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(
      await dialog.findByRole("button", { name: "Closing…" }),
    ).toBeDisabled();
    expect(mocks.close).toHaveBeenCalledExactlyOnceWith(7);

    // Subsequent fetches (simulating page refresh) return the saved CLOSED state.
    mocks.get.mockResolvedValue(closedTournament);
    await act(async () => resolveClose(closedTournament));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      /This tournament is closed/i,
    );
    expect(
      screen.queryByRole("button", { name: "Close Tournament" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit Tournament" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add event" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Register competitor" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /reopen/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open Event Traditional Forms" }),
    ).toHaveAttribute("href", "/events/41/results?tournamentId=7");

    // Simulate a full browser refresh with a brand-new QueryClient.
    unmount();
    renderWithQuery(<OverviewWorkspace />, makeClient());

    expect(
      await screen.findByRole("heading", { name: "Pinecrest Fall Tournament" }),
    ).toBeVisible();
    expect(screen.getByText("Closed")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Close Tournament" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit Tournament" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /reopen/i }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: "Open Event Traditional Forms" }),
    ).toBeVisible();
  });

  test("unposted events disable closing and say why", async () => {
    mocks.fetch.mockImplementation(async (url) =>
      url === "/api/tournaments/7/events"
        ? Response.json([
            postedEvent,
            {
              ...postedEvent,
              eventId: 42,
              name: "Weapons",
              status: "IN_PROGRESS",
              resultState: "DRAFT",
            },
            {
              ...postedEvent,
              eventId: 43,
              name: "Sparring",
              status: "SETUP",
              resultState: null,
            },
          ])
        : Response.json([]),
    );
    renderWithQuery(<OverviewWorkspace />);

    const trigger = await screen.findByRole("button", {
      name: "Close Tournament",
    });
    expect(
      await screen.findByText(/2 events have unposted results/),
    ).toBeVisible();
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAccessibleDescription(
      /Post results for every event before closing/,
    );
    fireEvent.click(trigger);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("un-posted events explain why closure failed and leave the displayed state unchanged", async () => {
    const user = userEvent.setup();
    mocks.close.mockRejectedValueOnce(
      new ApiError(
        "TOURNAMENT_EVENTS_NOT_POSTED",
        409,
        "Post the results for every event before closing the tournament.",
      ),
    );

    renderWithQuery(<OverviewWorkspace />);
    await user.click(await findEnabledClose());
    const dialog = within(
      screen.getByRole("dialog", { name: "Close tournament?" }),
    );
    await user.click(dialog.getByRole("button", { name: "Close tournament" }));

    const alert = await dialog.findByRole("alert");
    expect(alert).toHaveTextContent("Cannot close tournament yet.");
    expect(alert).toHaveTextContent(
      "Post the results for every event before closing the tournament.",
    );

    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("button", { name: "Close Tournament" }),
    ).toBeVisible();
    expect(screen.queryByText(/^Closed$/)).not.toBeInTheDocument();
  });

  test("a network or server failure leaves the tournament open and allows retry", async () => {
    const user = userEvent.setup();
    mocks.close
      .mockRejectedValueOnce(new ApiError("CONNECTION_ERROR"))
      .mockResolvedValueOnce(closedTournament);

    renderWithQuery(<OverviewWorkspace />);
    await user.click(await findEnabledClose());
    const dialog = within(
      screen.getByRole("dialog", { name: "Close tournament?" }),
    );
    await user.click(dialog.getByRole("button", { name: "Close tournament" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Unable to close tournament.",
    );
    expect(screen.queryByText(/^Closed$/)).not.toBeInTheDocument();

    mocks.get.mockResolvedValue(closedTournament);
    await user.click(dialog.getByRole("button", { name: "Close tournament" }));
    expect(await screen.findByText("Closed")).toBeVisible();
    expect(mocks.close).toHaveBeenCalledTimes(2);
  });
});

describe("closed tournaments remain viewable and hide or disable mutating actions", () => {
  beforeEach(() => {
    mocks.get.mockResolvedValue(closedTournament);
  });

  test("closed tournament overview lets an administrator start a separate tournament", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OverviewWorkspace />);

    const create = await screen.findByRole("button", {
      name: "Create New Tournament",
    });
    expect(create).toBeVisible();

    await user.click(create);
    expect(
      screen.getByRole("dialog", { name: "Create tournament" }),
    ).toBeVisible();
  });

  test("Events list keeps Open viewable and hides Create, Edit, and Delete", async () => {
    const client = makeClient();
    client.setQueryData(tournamentKeys.detail(7), closedTournament);
    renderWithQuery(<EventsList tournamentId={7} />, client);

    expect(
      await screen.findByRole("link", { name: "Open Traditional Forms" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Create event" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit Traditional Forms/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Delete Traditional Forms/i }),
    ).not.toBeInTheDocument();
  });

  test("Event details stay viewable with Edit scores and Edit event disabled and no un-post control", async () => {
    renderWithQuery(<EventDetails tournamentId={7} routeId="41" />);

    expect(
      await screen.findByRole("heading", { name: "Traditional Forms" }),
    ).toBeVisible();
    expect(await screen.findByText("Alex Smith")).toBeVisible();
    for (const name of ["Edit scores", "Edit event"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(
      screen.queryByRole("link", { name: "Edit scores" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /(Assign|Update) ring/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /(Assign|Update) scorekeeper/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add competitors" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Remove Alex Smith/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /un-?post/i }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText("Jordan Lee")).toBeVisible();
  });

  test("Competitors and Rings pages keep saved data viewable without register, add, edit, or delete actions", async () => {
    const { unmount } = renderWithQuery(<CompetitorsPage tournamentId={7} />);
    expect(await screen.findByText("Alex Smith")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Register Competitor" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /edit/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /delete|remove/i }),
    ).not.toBeInTheDocument();

    unmount();
    renderWithQuery(<RingsPage tournamentId={7} />);
    expect(await screen.findByText("Ring 04")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Add ring" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit ring/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Delete ring/i }),
    ).not.toBeInTheDocument();
  });

  test("Scorekeeper event screen disables score entry and hides ringside setup and calculate when closed", async () => {
    const inProgress = {
      ...postedEvent,
      status: "IN_PROGRESS" as const,
      resultState: "DRAFT" as const,
    };
    mocks.fetch.mockImplementation(async (url) => {
      switch (url) {
        case "/api/tournaments/7/events/41":
          return Response.json(inProgress);
        case "/api/tournaments/7/events/41/entries":
          return Response.json(entries);
        case "/api/tournaments/7/events/41/scores":
          return Response.json([]);
        default:
          return Response.json([]);
      }
    });
    renderWithQuery(
      <AssignedEventDetails tournamentId={7} routeId="41" closed />,
    );

    expect(await screen.findByLabelText("Alex Smith, Judge 1")).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Calculate results" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /un-?post/i }),
    ).not.toBeInTheDocument();
  });
});
