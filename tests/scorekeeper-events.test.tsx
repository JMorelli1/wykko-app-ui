import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AssignedEventsList } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedEventsList";
import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedEventDetails";

vi.mock("@/components/Session", () => ({
  useSession: () => ({ account: { accountRole: "scorekeeper", id: "2" } }),
}));

const fetchApi = vi.fn<typeof fetch>();

const eventsUrl = "/api/tournaments/7/events";

const assignedEvent = {
  eventId: 41,
  tournamentId: 7,
  name: "Sparring",
  judgeCount: 5,
  ring: null,
  entryCount: 2,
  status: "SETUP",
  scorekeeperId: 2,
};

const json = (body: unknown, status = 200) => Response.json(body, { status });

beforeEach(() => {
  fetchApi.mockReset();

  fetchApi.mockImplementation(async (url) => {
    if (url === eventsUrl) {
      return json([assignedEvent]);
    }

    if (url === `${eventsUrl}/41`) {
      return json(assignedEvent);
    }

    if (url === `${eventsUrl}/41/entries`) {
      return json([
        {
          eventEntryId: 1,
          eventId: 41,
          registrationId: 10,
          firstName: "Alex",
          lastName: "Smith",
        },
      ]);
    }

    throw new Error(`Unexpected request: ${url}`);
  });

  vi.stubGlobal("fetch", fetchApi);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderWithQuery(component: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  render(
    <QueryClientProvider client={queryClient}>{component}</QueryClientProvider>,
  );

  return queryClient;
}

test("shows the scorekeeper assigned events", async () => {
  renderWithQuery(<AssignedEventsList tournamentId={7} />);

  expect(
    await screen.findByRole("heading", {
      name: "My Events",
    }),
  ).toBeVisible();

  expect(await screen.findByText("Sparring")).toBeVisible();

  expect(
    screen.getByRole("link", {
      name: "Open Sparring",
    }),
  ).toHaveAttribute("href", "/myevents/41?tournamentId=7");
});

test("shows an empty state when no events are assigned", async () => {
  fetchApi.mockResolvedValueOnce(json([]));

  renderWithQuery(<AssignedEventsList tournamentId={7} />);

  expect(
    await screen.findByText(
      "You do not have any events assigned for this tournament.",
    ),
  ).toBeVisible();
});

test("shows an error state when assigned events cannot load", async () => {
  fetchApi.mockResolvedValueOnce(
    json(
      {
        message: "Unable to load events",
      },
      500,
    ),
  );

  renderWithQuery(<AssignedEventsList tournamentId={7} />);

  expect(
    await screen.findByText("Unable to load assigned events."),
  ).toBeVisible();
});

test("opens an assigned event and shows its competitors", async () => {
  renderWithQuery(<AssignedEventDetails tournamentId={7} routeId="41" />);

  expect(
    await screen.findByRole("heading", {
      name: "Sparring",
    }),
  ).toBeVisible();

  expect(await screen.findByText("Alex Smith")).toBeVisible();

  expect(
    screen.getByRole("link", {
      name: "Back to my events",
    }),
  ).toHaveAttribute("href", "/myevents?tournamentId=7");
});
