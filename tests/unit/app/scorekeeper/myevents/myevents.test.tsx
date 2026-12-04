import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/_components/AssignedEventDetails";
import { AssignedEventsList } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedEventsList";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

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
const mainRing = {
  ringId: 8,
  tournamentId: 7,
  name: "Main Ring",
  location: null,
};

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

  const card = within(await screen.findByRole("article", { name: "Sparring" }));
  expect(card.getByText("Assignment required")).toHaveAttribute(
    "data-variant",
    "warning",
  );
  expect(card.getByText("Setup")).toBeVisible();
  expect(
    card.getByRole("button", { name: "Assign ring for Sparring" }),
  ).toBeEnabled();
  // An event without a ring needs one before it can be opened.
  expect(card.queryByRole("link", { name: "Open Sparring" })).toBeNull();
});

test("refreshes available rings after a conflict and opens the event after assignment", async () => {
  const fetchDefault = fetchApi.getMockImplementation()!;
  const takenRing = { ...mainRing, ringId: 9, name: "Taken Ring" };
  let conflict = false;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === `${eventsUrl}/41/available-rings`)
      return json(conflict ? [mainRing] : [takenRing, mainRing]);
    if (url === "/api/auth/csrf")
      return json({ headerName: "X-CSRF-TOKEN", token: "token" });
    if (url === `${eventsUrl}/assignToRing`) {
      if (JSON.parse(init?.body as string).ringId === takenRing.ringId) {
        conflict = true;
        return json(
          {
            code: "RING_ALREADY_ASSIGNED",
            message: "That ring is already assigned.",
          },
          409,
        );
      }
      return json({ ...assignedEvent, ring: mainRing });
    }
    return fetchDefault(url, init);
  });
  renderWithQuery(<AssignedEventsList tournamentId={7} />);
  const trigger = await screen.findByRole("button", {
    name: "Assign ring for Sparring",
  });
  await userEvent.click(trigger);
  const dialog = within(screen.getByRole("dialog", { name: "Assign ring" }));
  await userEvent.click(
    await dialog.findByRole("radio", { name: "Taken Ring" }),
  );
  await userEvent.click(dialog.getByRole("button", { name: "Assign ring" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "That ring is already assigned.",
  );
  expect(dialog.queryByRole("radio", { name: "Taken Ring" })).toBeNull();
  await userEvent.click(
    await dialog.findByRole("radio", { name: "Main Ring" }),
  );
  await userEvent.click(dialog.getByRole("button", { name: "Assign ring" }));
  expect(await screen.findByText("Event ring assigned.")).toBeVisible();
  expect(screen.getByText("Main Ring")).toHaveAttribute(
    "data-variant",
    "success",
  );
  expect(screen.getByText("Ready to start")).toBeVisible();
  expect(
    screen.getByRole("link", {
      name: "Open Sparring",
    }),
  ).toHaveAttribute("href", "/myevents/41?tournamentId=7");
});

test("opens a published event on its results page, even with no ring", async () => {
  fetchApi.mockResolvedValueOnce(
    json([{ ...assignedEvent, status: "FINISHED", resultState: "PUBLISHED" }]),
  );
  renderWithQuery(<AssignedEventsList tournamentId={7} />);
  const open = await screen.findByRole("link", { name: "Open Sparring" });
  expect(open).toBeVisible();
  expect(open).toHaveAttribute("href", "/myevents/41/results?tournamentId=7");
  expect(screen.getByText("Finished")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Assign ring for Sparring" }),
  ).toBeNull();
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
      name: "Back to My Events",
    }),
  ).toHaveAttribute("href", "/myevents?tournamentId=7");
});
