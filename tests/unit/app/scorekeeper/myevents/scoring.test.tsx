import { AssignedEventDetails } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/_components/AssignedEventDetails";
import { ScoreEntryGrid } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/_components/ScoreEntryGrid";
import { AssignedEventResults } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/results/_components/AssignedEventResults";
import { PublishedResults } from "@/components/EventResults";
import { publishedResultsOptions } from "@/lib/scores/queries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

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
  router.push.mockReset();
  vi.stubGlobal("fetch", fetchApi);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const noContent = async () => new Response(null, { status: 204 });

function renderDetails({
  event: eventOverrides = {},
  page = "scoring",
  postResults = noContent,
  unpostResults = noContent,
  saveScore = async () => json(savedScores[0]),
  calculateResults = async () => json(standings),
}: {
  event?: Record<string, unknown>;
  page?: "scoring" | "results";
  postResults?: () => Promise<Response>;
  unpostResults?: () => Promise<Response>;
  saveScore?: () => Promise<Response>;
  calculateResults?: () => Promise<Response>;
} = {}) {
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
    resultState: null as string | null,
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
              score: 8 + chair / 2,
            })),
          );
    }

    if (url === "/api/auth/csrf") {
      return json({ token: "test-token", headerName: "X-CSRF-TOKEN" });
    }

    if (url === `${scoreUrl}/calculate` && options?.method === "POST") {
      return calculateResults();
    }

    if (url === `${scoreUrl}/post` && options?.method === "POST") {
      const response = await postResults();
      if (response.ok) Object.assign(event, posted);
      return response;
    }

    if (url === `${scoreUrl}/unpost` && options?.method === "POST") {
      const response = await unpostResults();
      if (response.ok) event.resultState = "DRAFT";
      return response;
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

  const Page = page === "results" ? AssignedEventResults : AssignedEventDetails;
  render(
    <QueryClientProvider client={queryClient}>
      <Page tournamentId={7} routeId="41" />
    </QueryClientProvider>,
  );
}

const posted = { status: "FINISHED", resultState: "PUBLISHED" };
const resultsPath = "/myevents/41/results?tournamentId=7";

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

test("invalid scores show in the competitor's error summary without saving", async () => {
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

test("score entry and calculation are unavailable before a ring is assigned", async () => {
  renderDetails({ event: { ring: null, status: "SETUP" } });

  const input = await screen.findByLabelText("Alex Smith, Judge 1");

  expect(input).toBeDisabled();
  expect(
    screen.getByText("A ring must be assigned before scores can be entered."),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Calculate results" }),
  ).toBeDisabled();
});

const calculateRequests = () =>
  fetchApi.mock.calls.filter(([url]) => url === `${scoreUrl}/calculate`);

test("calculate results computes the standings, then opens the review", async () => {
  renderDetails();

  const calculate = await screen.findByRole("button", {
    name: "Calculate results",
  });
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.click(calculate);

  await waitFor(() => expect(router.push).toHaveBeenCalledWith(resultsPath));
  expect(calculateRequests()).toHaveLength(1);
});

test("a calculation error stays on scoring and shows the API message", async () => {
  renderDetails({
    calculateResults: async () =>
      json({ message: "Standings service unavailable." }, 503),
  });

  const calculate = await screen.findByRole("button", {
    name: "Calculate results",
  });
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.click(calculate);

  expect(
    await screen.findByText("Standings service unavailable."),
  ).toBeVisible();
  expect(screen.getByText("Unable to calculate results.")).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
  expect(calculate).toBeEnabled();
});

test("calculate results waits for a save started by the action's preceding blur", async () => {
  const save = Promise.withResolvers<Response>();
  renderDetails({ saveScore: () => save.promise });

  const score = await screen.findByLabelText("Alex Smith, Judge 1");
  const calculate = screen.getByRole("button", { name: "Calculate results" });
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.change(score, { target: { value: "9.75" } });
  act(() => {
    fireEvent.blur(score);
    fireEvent.click(calculate);
  });

  expect(calculate).toBeDisabled();
  expect(
    await within(score.parentElement!).findByRole("status"),
  ).toHaveTextContent("Saving…");
  expect(router.push).not.toHaveBeenCalled();

  save.resolve(json({ ...savedScores[0], score: 9.75 }));
  await waitFor(() => expect(calculate).toBeEnabled());
  expect(calculateRequests()).toHaveLength(0);
  fireEvent.click(calculate);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith(resultsPath));
  expect(score).toHaveValue("9.75");
});

test("a failed save keeps calculation unavailable", async () => {
  renderDetails({
    saveScore: async () => json({ message: "Score service unavailable." }, 503),
  });

  const score = await screen.findByLabelText("Alex Smith, Judge 1");
  const calculate = screen.getByRole("button", { name: "Calculate results" });
  await waitFor(() => expect(calculate).toBeEnabled());
  fireEvent.change(score, { target: { value: "9.75" } });
  fireEvent.blur(score);

  expect(await screen.findByText("Score service unavailable.")).toBeVisible();
  expect(calculate).toBeDisabled();
  fireEvent.click(calculate);
  expect(router.push).not.toHaveBeenCalled();
});

test("posted results hide the score grid and link to the results page", async () => {
  renderDetails({ event: posted });

  expect(
    await screen.findByText(
      "Scores posted. Event changes are locked. To correct scores, unpost the results first.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "View results" })).toHaveAttribute(
    "href",
    resultsPath,
  );
  expect(
    screen.queryByLabelText("Alex Smith, Judge 1"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Score entry" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Calculate results" }),
  ).not.toBeInTheDocument();
  expect(fetchApi.mock.calls.some(([url]) => url === scoreUrl)).toBe(false);
});

test("unposted results reopen score entry but keep the roster locked", async () => {
  renderDetails({ event: { status: "FINISHED", resultState: "DRAFT" } });

  const input = await screen.findByLabelText("Alex Smith, Judge 1");
  await waitFor(() => expect(input).toBeEnabled());
  expect(screen.getByText("Results unposted.")).toBeVisible();
  expect(screen.queryByText("Ring setup and roster")).not.toBeInTheDocument();
});

test("opening results before scoring is complete explains what is missing", async () => {
  renderDetails({ page: "results", event: { ring: null, status: "SETUP" } });

  expect(await screen.findByText("Results aren’t ready yet.")).toBeVisible();
  expect(
    screen.getByText(
      "Assign a ring and enter every score, then calculate results from scoring.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Go to scoring" })).toHaveAttribute(
    "href",
    "/myevents/41?tournamentId=7",
  );
  expect(calculateRequests()).toHaveLength(0);
});

test("opening results with every score entered calculates the review", async () => {
  renderDetails({ page: "results" });

  const review = await screen.findByRole("region", { name: "Results review" });
  expect(within(review).getByText("3 total points")).toBeVisible();
  expect(within(review).getByText("How are results calculated?")).toBeVisible();
  expect(calculateRequests()).toHaveLength(1);
  expect(
    screen.queryByRole("button", { name: "Calculate results" }),
  ).not.toBeInTheDocument();
});

const postingRequests = () =>
  fetchApi.mock.calls.filter(([url]) => url === `${scoreUrl}/post`);
const unpostingRequests = () =>
  fetchApi.mock.calls.filter(([url]) => url === `${scoreUrl}/unpost`);

async function reviewResults() {
  const review = await screen.findByRole("region", { name: "Results review" });
  expect(screen.getByRole("heading", { name: "Review results" })).toHaveFocus();
  expect(within(review).getByText("3 total points")).toBeVisible();
  expect(within(review).getByText("Draft – not posted")).toBeVisible();
  expect(
    within(review).getByRole("link", { name: "Edit scores" }),
  ).toHaveAttribute("href", "/myevents/41?tournamentId=7");
  fireEvent.click(within(review).getByRole("button", { name: "Post scores" }));
  return screen.findByRole("dialog", { name: "Post scores?" });
}

test("cancelling the confirmation sends no posting request", async () => {
  renderDetails({ page: "results" });
  const dialog = await reviewResults();
  expect(postingRequests()).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Post scores" })).toBeVisible();
  expect(postingRequests()).toHaveLength(0);
});

test("confirmation posts once and shows the published API standings with Unpost", async () => {
  renderDetails({ page: "results" });
  const dialog = await reviewResults();
  expect(postingRequests()).toHaveLength(0);
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm posting",
  });
  fireEvent.click(confirm);
  fireEvent.click(confirm);

  const published = await screen.findByRole("region", {
    name: "Published results",
  });
  expect(await within(published).findByText("6 total points")).toBeVisible();
  expect(
    within(published).getByText("Scores posted. Event changes are locked."),
  ).toBeVisible();
  expect(
    within(published).getByRole("button", { name: "Unpost results" }),
  ).toBeVisible();
  expect(
    within(published).queryByRole("link", { name: "Presentation view" }),
  ).not.toBeInTheDocument();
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
});

test("a rejected post shows the API error and keeps the draft under review", async () => {
  renderDetails({
    page: "results",
    postResults: async () =>
      json(
        {
          code: "CALCULATION_REQUIRED",
          message: "Calculate and review the current results before posting.",
        },
        409,
      ),
  });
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
  expect(screen.getByRole("region", { name: "Results review" })).toBeVisible();
});

test("published results link back to My Events instead of scoring", async () => {
  renderDetails({ page: "results", event: posted });

  await screen.findByRole("button", { name: "Unpost results" });
  expect(
    screen.getByRole("link", { name: "Back to My Events" }),
  ).toHaveAttribute("href", "/myevents?tournamentId=7");
  expect(
    screen.queryByRole("link", { name: "Back to scoring" }),
  ).not.toBeInTheDocument();
});

test("unposting asks for confirmation, then returns to score entry", async () => {
  renderDetails({ page: "results", event: posted });

  const unpost = await screen.findByRole("button", { name: "Unpost results" });
  fireEvent.click(unpost);
  const dialog = await screen.findByRole("dialog", { name: "Unpost results?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(unpostingRequests()).toHaveLength(0);

  fireEvent.click(unpost);
  const confirm = within(
    await screen.findByRole("dialog", { name: "Unpost results?" }),
  ).getByRole("button", { name: "Confirm unpost" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);

  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith("/myevents/41?tournamentId=7"),
  );
  expect(
    screen.queryByRole("region", { name: "Published results" }),
  ).not.toBeInTheDocument();
  expect(unpostingRequests()).toEqual([
    [
      `${scoreUrl}/unpost`,
      expect.objectContaining({
        method: "POST",
        headers: { "X-CSRF-TOKEN": "test-token" },
      }),
    ],
  ]);
});

test("a rejected unpost shows the API error and keeps the results posted", async () => {
  renderDetails({
    page: "results",
    event: posted,
    unpostResults: async () =>
      json(
        {
          code: "TOURNAMENT_CLOSED",
          message: "The tournament is closed.",
        },
        409,
      ),
  });

  fireEvent.click(
    await screen.findByRole("button", { name: "Unpost results" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Unpost results?" });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm unpost" }),
  );

  const alert = await within(dialog).findByRole("alert");
  expect(alert).toHaveTextContent("Unable to unpost results.");
  expect(alert).toHaveTextContent("The tournament is closed.");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.getByRole("region", { name: "Published results" }),
  ).toBeVisible();
});

test("published standings offer no Unpost unless the page allows it", async () => {
  fetchApi.mockImplementation(async (url) => {
    if (url === `${scoreUrl}/published`) return json(standings);
    if (url === scoreUrl) return json([]);
    throw new Error(`Unexpected request: ${url}`);
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PublishedResults
        event={{
          eventId: 41,
          tournamentId: 7,
          name: "Sparring",
          judgeCount: 3,
          status: "FINISHED",
          resultState: "PUBLISHED",
          scorekeeperId: 2,
          ring: null,
        }}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByText("Alex Smith")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Unpost results" }),
  ).not.toBeInTheDocument();
});

test("published standings expand to show judge scores and recover from a refresh error", async () => {
  fetchApi.mockImplementation(async (url, options) => {
    if (url === `${scoreUrl}/published` && options?.method === "GET")
      return json(standings);
    if (url === scoreUrl && options?.method === "GET")
      return json(
        [1, 2, 3].map((chair) => ({
          ...savedScores[0],
          judgeChairNumber: chair,
          score: 8 + chair / 2,
        })),
      );
    throw new Error(`Unexpected request: ${url}`);
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <PublishedResults
        event={{
          eventId: 41,
          tournamentId: 7,
          name: "Sparring",
          judgeCount: 3,
          status: "FINISHED",
          resultState: "PUBLISHED",
          scorekeeperId: 2,
          ring: null,
        }}
      />
    </QueryClientProvider>,
  );

  const winner = await screen.findByRole("button", { name: /Alex Smith/ });
  expect(winner).toHaveTextContent("1st place");
  expect(winner).toHaveTextContent("avg points");
  expect(winner).toHaveAttribute("aria-expanded", "true");
  expect(await screen.findByText("Judge 3")).toBeVisible();
  expect(screen.getByText("9.5")).toBeVisible();
  fireEvent.click(winner);
  expect(winner).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText("Judge 3")).not.toBeInTheDocument();
  expect(fetchApi.mock.calls.map(([url]) => url).sort()).toEqual([
    scoreUrl,
    `${scoreUrl}/published`,
  ]);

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
  expect(screen.getByText("Alex Smith")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
});
