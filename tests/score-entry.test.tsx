import {
  fireEvent,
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

vi.mock("@/components/Session", () => ({
  useSession: () => ({ account: { accountRole: "scorekeeper", id: "2" } }),
}));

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
  unpostResults: () => Response = () => new Response(null, { status: 204 }),
  tournamentStatus = "ACTIVE",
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

  let reposted = false;
  fetchApi.mockImplementation(async (url, options) => {
    if (url === "/api/tournaments/7") {
      return json({
        tournamentId: 7,
        name: "Fall Tournament",
        venue: "Community Center",
        startTimestamp: "2026-10-24T15:00:00Z",
        status: tournamentStatus,
      });
    }

    if (url === eventUrl) {
      return json(event);
    }

    if (url === entriesUrl) {
      return json(entries);
    }

    if (url === scoreUrl) {
      return json(savedScores);
    }

    if (url === "/api/auth/csrf") {
      return json({ token: "test-token", headerName: "X-CSRF-TOKEN" });
    }

    if (url === `${scoreUrl}/calculate` && options?.method === "POST") {
      return json(standings);
    }

    if (url === `${scoreUrl}/post` && options?.method === "POST") {
      const response = await postResults();
      reposted = response.ok;
      return response;
    }

    if (url === `${scoreUrl}/unpost` && options?.method === "POST") {
      return unpostResults();
    }

    if (url === `${scoreUrl}/published` && options?.method === "GET") {
      return json({
        ...standings,
        standings: [
          {
            ...standings.standings[0],
            placementTotal: reposted ? 6 : 9,
            average: reposted ? 2 : 3,
          },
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

  expect(await screen.findByLabelText("Alex Smith, Judge 1")).toHaveValue(9.25);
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

  expect(input).toHaveValue(9.5);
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
  expect(within(review).getByRole("cell", { name: "3" })).toBeVisible();
  fireEvent.click(within(review).getByRole("button", { name: "Post Scores" }));
  return screen.findByRole("dialog", { name: "Post scores?" });
}

test("cancelling the confirmation sends no posting request", async () => {
  renderDetails();
  const dialog = await reviewResults();
  expect(postingRequests()).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Post Scores" })).toBeVisible();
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
  expect(screen.getByText("FINISHED")).toBeVisible();
  expect(
    within(presentation).getByRole("link", { name: "Presentation view" }),
  ).toHaveAttribute("href", "/results/7/41");
  const score = screen.getByLabelText("Alex Smith, Judge 1");
  expect(score).toBeDisabled();
  fireEvent.blur(score);
  expect(
    screen.queryByRole("button", { name: "Post Scores" }),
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
    screen.queryByRole("button", { name: "Post Scores" }),
  ).not.toBeInTheDocument();
});

const publishedEvent = { status: "FINISHED", resultState: "PUBLISHED" };

test.each([publishedEvent, { status: "IN_PROGRESS", resultState: "STALE" }])(
  "a closed tournament keeps the scorekeeper's $resultState results read-only",
  async (event) => {
    renderDetails(event, undefined, undefined, "CLOSED");
    expect(
      await screen.findByText(/assigned event · tournament closed/i),
    ).toBeVisible();
    expect(await screen.findByLabelText("Alex Smith, Judge 1")).toBeDisabled();
    expect(
      screen.getByRole("region", { name: "Published results" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Un-post" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Calculate results" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Post Scores" }),
    ).not.toBeInTheDocument();
  },
);

test("the assigned scorekeeper can reopen an event and replace its results only after a successful repost", async () => {
  const post = vi
    .fn<() => Promise<Response>>()
    .mockResolvedValueOnce(
      json({ code: "POST_FAILED", message: "Please retry posting." }, 409),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  renderDetails(publishedEvent, post);

  const unpost = await screen.findByRole("button", { name: "Un-post" });
  const published = screen.getByRole("region", { name: "Published results" });
  expect(
    await within(published).findByRole("cell", { name: "9" }),
  ).toBeVisible();
  expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeDisabled();

  fireEvent.click(unpost);
  await waitFor(() =>
    expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeEnabled(),
  );
  expect(screen.getByText("IN_PROGRESS")).toBeVisible();
  expect(screen.queryByText(/under revision/i)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Post Scores" }),
  ).not.toBeInTheDocument();
  expect(within(published).getByRole("cell", { name: "9" })).toBeVisible();

  const dialog = await reviewResults();
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm posting",
  });
  fireEvent.click(confirm);
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Please retry posting.",
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.getByText("IN_PROGRESS")).toBeVisible();
  expect(within(published).getByRole("cell", { name: "9" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Post Scores" }));
  const retry = await screen.findByRole("dialog", { name: "Post scores?" });
  fireEvent.click(
    within(retry).getByRole("button", { name: "Confirm posting" }),
  );
  expect(
    await within(published).findByRole("cell", { name: "6" }),
  ).toBeVisible();
  expect(
    within(published).queryByRole("cell", { name: "9" }),
  ).not.toBeInTheDocument();
  expect(screen.getByText("FINISHED")).toBeVisible();
  expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeDisabled();
});

test("a rejected un-post leaves the published event unchanged", async () => {
  renderDetails(publishedEvent, undefined, () =>
    json(
      { code: "TOURNAMENT_CLOSED", message: "The tournament is closed." },
      409,
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Un-post" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The tournament is closed.",
  );
  expect(screen.getByText("FINISHED")).toBeVisible();
  expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeDisabled();
  expect(
    await within(
      screen.getByRole("region", { name: "Published results" }),
    ).findByRole("cell", { name: "9" }),
  ).toBeVisible();
});

test("an unassigned scorekeeper has no un-post action", async () => {
  renderDetails({ ...publishedEvent, scorekeeperId: 3 });
  expect(
    await screen.findByRole("region", { name: "Published results" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Un-post" }),
  ).not.toBeInTheDocument();
});

test("reopening the page during corrections shows the last published standings", async () => {
  renderDetails({ status: "IN_PROGRESS", resultState: "STALE" });
  const published = await screen.findByRole("region", {
    name: "Published results",
  });
  expect(
    await within(published).findByRole("cell", { name: "9" }),
  ).toBeVisible();
  expect(screen.getByLabelText("Alex Smith, Judge 1")).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: "Post Scores" }),
  ).not.toBeInTheDocument();
});
