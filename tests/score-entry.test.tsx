import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedEventDetails";
import { ScoreEntryGrid } from "@/app/(protected)/(scorekeeper)/myevents/_components/ScoreEntryGrid";

const fetchApi = vi.fn<typeof fetch>();

const scoreUrl = "/api/tournaments/7/events/41/scores";
const eventUrl = "/api/tournaments/7/events/41";
const entriesUrl = `${eventUrl}/entries`;

const entries = [
  {
    eventEntryId: 1,
    eventId: 41,
    registrationId: 10,
    firstName: "Alex",
    lastName: "Smith",
  },
];

const savedScores = [
  {
    eventId: 41,
    eventEntryId: 1,
    registrationId: 10,
    judgeChairNumber: 1,
    score: 9.25,
  },
];

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

beforeEach(() => {
  fetchApi.mockReset();
  vi.stubGlobal("fetch", fetchApi);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDetails(
  eventOverrides: Record<string, unknown> = {},
) {
  const event = {
    eventId: 41,
    tournamentId: 7,
    name: "Sparring",
    judgeCount: 3,
    entryCount: 1,
    ring: {
      ringId: 1,
      tournamentId: 7,
      name: "Main Ring",
      location: null,
    },
    status: "IN_PROGRESS",
    resultState: null,
    scorekeeperId: 2,
    ...eventOverrides,
  };

  fetchApi.mockImplementation(async (url) => {
    if (url === eventUrl) {
      return json(event);
    }

    if (url === entriesUrl) {
      return json(entries);
    }

    if (url === scoreUrl) {
      return json(savedScores);
    }

    throw new Error(`Unexpected request: ${url}`);
  });

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <AssignedEventDetails tournamentId={7} routeId="41" />
    </QueryClientProvider>,
  );
}

test("saved scores reappear in the correct judge field", async () => {
  render(
    <ScoreEntryGrid
      tournamentId={7}
      eventId={41}
      judgeCount={3}
      entries={entries}
      scores={savedScores}
    />,
  );

  expect(
    await screen.findByLabelText("Alex Smith, Judge 1"),
  ).toHaveValue(9.25);
});

test("corrected scores are sent to the API", async () => {
  fetchApi.mockImplementation(async (url, options) => {
    if (url === "/api/auth/csrf") {
      return json({
        token: "test-token",
        headerName: "X-CSRF-TOKEN",
      });
    }

    if (url === scoreUrl && options?.method === "PUT") {
      return json({
        eventId: 41,
        eventEntryId: 1,
        registrationId: 10,
        judgeChairNumber: 1,
        score: 9.5,
      });
    }

    throw new Error(`Unexpected request: ${url}`);
  });

  render(
    <ScoreEntryGrid
      tournamentId={7}
      eventId={41}
      judgeCount={3}
      entries={entries}
      scores={savedScores}
    />,
  );

  const input = await screen.findByLabelText(
    "Alex Smith, Judge 1",
  );

  fireEvent.change(input, {
    target: { value: "9.5" },
  });

  fireEvent.blur(input);

  await waitFor(() => {
    expect(fetchApi).toHaveBeenCalledWith(
      scoreUrl,
      expect.objectContaining({
        method: "PUT",
      }),
    );
  });

  const putCall = fetchApi.mock.calls.find(
    ([url, options]) =>
      url === scoreUrl && options?.method === "PUT",
  );

  expect(JSON.parse(String(putCall?.[1]?.body))).toEqual({
    entryId: 1,
    judgeChairNumber: 1,
    score: 9.5,
  });
});

test("invalid scores show an error beside the field without saving", async () => {
  render(
    <ScoreEntryGrid
      tournamentId={7}
      eventId={41}
      judgeCount={3}
      entries={entries}
      scores={[]}
    />,
  );

  const input = screen.getByLabelText("Alex Smith, Judge 1");

  fireEvent.change(input, {
    target: { value: "10.5" },
  });

  fireEvent.blur(input);

  expect(
    await screen.findByRole("alert"),
  ).toHaveTextContent(
    "Enter a score from 0 to 10 with up to 3 decimal places.",
  );

  expect(fetchApi).not.toHaveBeenCalled();
});

test("a failed save keeps the entered value visible", async () => {
  fetchApi.mockImplementation(async (url, options) => {
    if (url === "/api/auth/csrf") {
      return json({
        token: "test-token",
        headerName: "X-CSRF-TOKEN",
      });
    }

    if (url === scoreUrl && options?.method === "PUT") {
      return json(
        {
          code: "DUPLICATE_SCORE",
          message: "This judge already used that score.",
        },
        409,
      );
    }

    throw new Error(`Unexpected request: ${url}`);
  });

  render(
    <ScoreEntryGrid
      tournamentId={7}
      eventId={41}
      judgeCount={3}
      entries={entries}
      scores={savedScores}
    />,
  );

  const input = await screen.findByLabelText(
    "Alex Smith, Judge 1",
  );

  fireEvent.change(input, {
    target: { value: "9.5" },
  });

  fireEvent.blur(input);

  expect(await screen.findByRole("alert")).toBeVisible();

  expect(input).toHaveValue(9.5);
});

test("score entry is disabled before a ring is assigned", async () => {
  renderDetails({
    ring: null,
    status: "SETUP",
  });

  const input = await screen.findByLabelText(
    "Alex Smith, Judge 1",
  );

  expect(input).toBeDisabled();

  expect(
    screen.getByText(
      "A ring must be assigned before scores can be entered.",
    ),
  ).toBeVisible();
});

test("score entry is disabled while results are published", async () => {
  renderDetails({
    status: "FINISHED",
    resultState: "PUBLISHED",
  });

  const input = await screen.findByLabelText(
    "Alex Smith, Judge 1",
  );

  expect(input).toBeDisabled();

  expect(
    screen.getByText(
      "Unpost the event before correcting scores.",
    ),
  ).toBeVisible();
});