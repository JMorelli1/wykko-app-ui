import {
  fireEvent,
  act,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/_components/AssignedEventDetails";
import { PublishedResults } from "@/components/EventResults/EventResults";
import { ScoreEntryGrid } from "@/app/(protected)/(scorekeeper)/myevents/_components/ScoreEntryGrid";
import { publishedResultsOptions } from "@/lib/scores/queries";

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

const standings = {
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

const json = (body: unknown, status = 200) => Response.json(body, { status });

beforeEach(() => {
  fetchApi.mockReset();
  vi.stubGlobal("fetch", fetchApi);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDetails(
  eventOverrides: Record<string, unknown> = {},
  postResults: () => Promise<Response> = async () =>
    new Response(null, { status: 204 }),
  saveScore: () => Promise<Response> = async () => json(savedScores[0]),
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

  fetchApi.mockImplementation(async (url, options) => {
    if (url === eventUrl) {
      return json(event);
    }

    if (url === entriesUrl) {
      return json(entries);
    }

    if (url === scoreUrl) {
      return options?.method === "PUT"
        ? saveScore()
        : json(
            [1, 2, 3].map((chair) => ({
              ...savedScores[0],
              judgeChairNumber: chair,
            })),
          );
    }

    if (url === "/api/auth/csrf") {
      return json({ token: "test-token", headerName: "X-CSRF-TOKEN" });
    }

    if (url === `${scoreUrl}/calculate` && options?.method === "POST") {
      return json(standings);
    }

    if (url === `${scoreUrl}/post` && options?.method === "POST") {
      return postResults();
    }

    if (url === `${scoreUrl}/published` && options?.method === "GET") {
      return json({
        ...standings,
        standings: [
          { ...standings.standings[0], placementTotal: 6, average: 2 },
        ],
      });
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

  expect(await screen.findByLabelText("Alex Smith, Judge 1")).toHaveValue(
    "9.25",
  );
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

  const input = await screen.findByLabelText("Alex Smith, Judge 1");

  fireEvent.change(input, {
    target: { value: "9,5" },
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
    ([url, options]) => url === scoreUrl && options?.method === "PUT",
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

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Enter a score from 0 to 10 with up to 3 decimal places.",
  );

  expect(input).toHaveAccessibleDescription(
    /Alex Smith, Judge 1: Enter a score/,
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

  const input = await screen.findByLabelText("Alex Smith, Judge 1");

  fireEvent.change(input, {
    target: { value: "9.5" },
  });

  fireEvent.blur(input);

  expect(await screen.findByRole("alert")).toBeVisible();

  expect(input).toHaveValue("9.5");
});

test("score entry is disabled before a ring is assigned", async () => {
  renderDetails({
    ring: null,
    status: "SETUP",
  });

  const input = await screen.findByLabelText("Alex Smith, Judge 1");

  expect(input).toBeDisabled();

  expect(
    screen.getByText("A ring must be assigned before scores can be entered."),
  ).toBeVisible();
});

test("calculation waits for a save started by the action's preceding blur", async () => {
  const save = Promise.withResolvers<Response>();
  renderDetails({}, undefined, () => save.promise);

  const score = await screen.findByLabelText("Alex Smith, Judge 1");
  const calculate = screen.getByRole("button", { name: "Calculate results" });
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.change(score, { target: { value: "9.5" } });
  act(() => {
    fireEvent.blur(score);
    fireEvent.click(calculate);
  });

  expect(calculate).toBeDisabled();
  expect(
    await within(score.parentElement!).findByRole("status"),
  ).toHaveTextContent("Saving…");
  expect(
    fetchApi.mock.calls.some(([url]) => url === `${scoreUrl}/calculate`),
  ).toBe(false);

  save.resolve(json({ ...savedScores[0], score: 9.5 }));
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.click(calculate);
  expect(
    await screen.findByRole("heading", { name: "Review results" }),
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Back to scores" }));
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Score entry" })).toHaveFocus(),
  );
  expect(score).toHaveValue("9.5");
});

test("score entry is disabled while results are published", async () => {
  renderDetails({
    status: "FINISHED",
    resultState: "PUBLISHED",
  });

  const input = await screen.findByLabelText("Alex Smith, Judge 1");

  expect(input).toBeDisabled();

  expect(
    screen.getByText("Scores posted. Event changes are locked."),
  ).toBeVisible();
});

const postingRequests = () =>
  fetchApi.mock.calls.filter(([url]) => url === `${scoreUrl}/post`);

async function reviewResults() {
  const calculate = await screen.findByRole("button", {
    name: "Calculate results",
  });
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.click(calculate);
  const review = await screen.findByRole("region", { name: "Results review" });
  expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeDisabled();
  expect(within(review).getByRole("cell", { name: "3" })).toBeVisible();
  fireEvent.click(within(review).getByRole("button", { name: "Post scores" }));
  return screen.findByRole("dialog", { name: "Post scores?" });
}

test("cancelling the confirmation sends no posting request", async () => {
  renderDetails();
  const dialog = await reviewResults();
  expect(postingRequests()).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Post scores" })).toBeVisible();
  expect(postingRequests()).toHaveLength(0);
});

test("confirmation posts once, locks score entry, and shows the published API standings", async () => {
  renderDetails();
  const dialog = await reviewResults();
  expect(postingRequests()).toHaveLength(0);
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm posting",
  });
  fireEvent.click(confirm);
  fireEvent.click(confirm);

  const presentation = await screen.findByRole("region", {
    name: "Published results",
  });
  expect(
    await within(presentation).findByRole("cell", { name: "6" }),
  ).toBeVisible();
  expect(
    within(presentation).getByText("Scores posted. Event changes are locked."),
  ).toBeVisible();
  expect(screen.getByText("Finished")).toBeVisible();
  expect(
    within(presentation).getByRole("link", { name: "Presentation view" }),
  ).toHaveAttribute("href", "/results/7/41");
  const score = screen.getByLabelText("Alex Smith, Judge 1");
  expect(score).toBeDisabled();
  fireEvent.blur(score);
  expect(
    screen.queryByRole("button", { name: "Post scores" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(postingRequests()).toEqual([
    [
      `${scoreUrl}/post`,
      expect.objectContaining({
        method: "POST",
        body: undefined,
        headers: { "X-CSRF-TOKEN": "test-token" },
      }),
    ],
  ]);
  expect(fetchApi).toHaveBeenCalledWith(
    `${scoreUrl}/published`,
    expect.objectContaining({ method: "GET" }),
  );
  expect(
    fetchApi.mock.calls.some(([, options]) => options?.method === "PUT"),
  ).toBe(false);
});

test("a rejected post shows the API error and keeps the event editable", async () => {
  renderDetails({}, async () =>
    json(
      {
        code: "CALCULATION_REQUIRED",
        message: "Calculate and review the current results before posting.",
      },
      409,
    ),
  );
  const dialog = await reviewResults();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm posting" }),
  );

  const alert = await within(dialog).findByRole("alert");
  expect(alert).toHaveTextContent("Unable to post scores.");
  expect(alert).toHaveTextContent(
    "Calculate and review the current results before posting.",
  );
  expect(screen.queryByText(/Scores posted/)).not.toBeInTheDocument();
  expect(
    fetchApi.mock.calls.some(([url]) => url === `${scoreUrl}/published`),
  ).toBe(false);
  expect(postingRequests()).toHaveLength(1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Back to scores" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeEnabled(),
  );
});

test("the standalone presentation requests published standings only", async () => {
  fetchApi.mockImplementation(async (url, options) => {
    if (url === eventUrl)
      return json({
        eventId: 41,
        tournamentId: 7,
        name: "Sparring",
        judgeCount: 3,
        status: "FINISHED",
        scorekeeperId: 2,
        ring: null,
      });
    if (url === `${scoreUrl}/published` && options?.method === "GET")
      return json(standings);
    throw new Error(`Unexpected request: ${url}`);
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <PublishedResults tournamentId={7} eventId={41} presentation />
    </QueryClientProvider>,
  );

  expect(
    await screen.findByRole("heading", { level: 1, name: "Sparring" }),
  ).toBeVisible();
  expect(
    await screen.findByRole("rowheader", { name: "Alex Smith" }),
  ).toBeVisible();
  expect(fetchApi.mock.calls.map(([url]) => url).sort()).toEqual([
    eventUrl,
    `${scoreUrl}/published`,
  ]);
  expect(
    screen.queryByRole("button", { name: "Post scores" }),
  ).not.toBeInTheDocument();

  fetchApi.mockImplementationOnce(async () =>
    json({ message: "Results temporarily unavailable." }, 503),
  );
  await queryClient.invalidateQueries({
    queryKey: publishedResultsOptions(7, 41).queryKey,
    exact: true,
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not refresh published results.",
  );
  expect(screen.getByRole("rowheader", { name: "Alex Smith" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
});
