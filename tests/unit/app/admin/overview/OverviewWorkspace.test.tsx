import { OverviewWorkspace } from "@/app/(protected)/(admin)/overview/_components/OverviewWorkspace";
import { ApiError } from "@/lib/api/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { stubLocationReplace } from "@/tests/helpers";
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
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  fetch: vi.fn<(url: string) => Promise<Response>>(),
  replace: vi.fn(),
  params: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/overview",
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => mocks.params,
}));
vi.mock("@/components/Session", () => ({
  useSession: () => ({ status: "ready", account: { accountRole: "admin" } }),
}));
vi.mock("@/lib/tournaments/client", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/lib/tournaments/client")>();
  return {
    createTournamentClient: () => ({
      ...original.createTournamentClient(),
      create: mocks.create,
      get: mocks.get,
      list: mocks.list,
    }),
  };
});
vi.mock("@/lib/tournaments/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "America/New_York",
}));

const savedTournament = {
  tournamentId: 7,
  name: "New tournament",
  venue: "Gym",
  startTimestamp: "2026-11-15T15:00:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.params = new URLSearchParams("view=compact");
  mocks.list.mockResolvedValue([]);
  mocks.get.mockResolvedValue(savedTournament);
  mocks.fetch.mockImplementation(async () => Response.json([]));
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(<OverviewWorkspace />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

  return { ...view, client };
}

async function openCreationDialog(user = userEvent.setup()) {
  const trigger = await screen.findByRole("button", {
    name: "Create Tournament",
  });
  await user.click(trigger);
  return {
    trigger,
    dialog: within(screen.getByRole("dialog", { name: "Create tournament" })),
    user,
  };
}

function enterTournament(dialog: ReturnType<typeof within>) {
  for (const [label, value] of [
    ["Tournament Name", " New tournament "],
    ["Venue", " Gym "],
    ["Start Date", "2026-11-15"],
    ["Start Time", "10:00"],
  ]) {
    fireEvent.change(dialog.getByLabelText(label), { target: { value } });
  }
}

test("the empty Overview opens a dialog and cancel restores focus and clears the draft", async () => {
  setup();
  expect(
    await screen.findByRole("heading", {
      name: "Let's set up your tournament",
    }),
  ).toBeVisible();
  const { trigger, dialog, user } = await openCreationDialog();
  await user.type(dialog.getByLabelText("Tournament Name"), "Draft");
  await user.click(dialog.getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(mocks.create).not.toHaveBeenCalled();
  await user.click(trigger);
  expect(screen.getByLabelText("Tournament Name")).toHaveValue("");
});

test("warns admins when no tournament is active", async () => {
  mocks.params.set("tournamentId", "7");
  mocks.list.mockResolvedValue([{ ...savedTournament, status: "SETUP" }]);
  mocks.get.mockResolvedValue({ ...savedTournament, status: "SETUP" });
  setup();
  expect(await screen.findByText("No tournament is active.")).toBeVisible();
  expect(
    screen.getByText(
      "Create a tournament, or make one active from Manage tournaments in the account menu.",
    ),
  ).toBeVisible();
});

test("shows no active-tournament notice while one is active", async () => {
  mocks.params.set("tournamentId", "7");
  mocks.list.mockResolvedValue([{ ...savedTournament, status: "ACTIVE" }]);
  mocks.get.mockResolvedValue({ ...savedTournament, status: "ACTIVE" });
  setup();
  expect(
    await screen.findByRole("heading", { name: savedTournament.name }),
  ).toBeVisible();
  await waitFor(() => expect(mocks.list).toHaveBeenCalled());
  await screen.findByText("No events are in progress.");
  expect(screen.queryByText("No tournament is active.")).toBeNull();
});

test("a closed tournament keeps one create action alongside the notice", async () => {
  mocks.params.set("tournamentId", "7");
  mocks.list.mockResolvedValue([{ ...savedTournament, status: "CLOSED" }]);
  mocks.get.mockResolvedValue({ ...savedTournament, status: "CLOSED" });
  setup();
  expect(await screen.findByText("No tournament is active.")).toBeVisible();
  expect(screen.getAllByRole("button", { name: /Create/ })).toHaveLength(1);
});

test("a selected tournament with no activity shows its details, zero counts and disabled actions", async () => {
  mocks.params.set("tournamentId", "7");
  mocks.list.mockResolvedValue([{ ...savedTournament, status: "ACTIVE" }]);
  setup();
  expect(
    await screen.findByRole("heading", { name: savedTournament.name }),
  ).toBeVisible();
  // The URL's ID is used as is; the list only feeds the no-active notice.
  expect(mocks.get).toHaveBeenCalledWith(7);
  expect(screen.getByText("November 15, 2026").parentElement).toHaveTextContent(
    "November 15, 2026 · Gym",
  );
  expect(await screen.findByText("No events are in progress.")).toBeVisible();
  expect(screen.getByText("No events are completed yet.")).toBeVisible();
  expect(screen.getAllByText("Showing 0 of 0")).toHaveLength(2);
  expect(
    screen.getAllByRole("definition").map((item) => item.textContent),
  ).toEqual(["0", "0", "0"]);
  // With no events there is nothing unposted, so the tournament can close.
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Close Tournament" }),
    ).toBeEnabled(),
  );
  expect(
    screen.queryByRole("button", { name: "Create Tournament" }),
  ).not.toBeInTheDocument();
});

test("no events in progress shows only the empty message, without a link to all events", async () => {
  mocks.params.set("tournamentId", "7");
  mocks.list.mockResolvedValue([{ ...savedTournament, status: "ACTIVE" }]);
  mocks.fetch.mockImplementation(async (url) =>
    Response.json(
      url === "/api/tournaments/7/events"
        ? [
            {
              eventId: 1,
              tournamentId: 7,
              name: "Forms",
              judgeCount: 3,
              entryCount: 0,
              ring: null,
              status: "SETUP",
              scorekeeperId: null,
            },
          ]
        : [],
    ),
  );
  setup();
  const inProgress = within(
    await screen.findByRole("region", { name: "Events in progress" }),
  );
  expect(
    await inProgress.findByText("No events are in progress."),
  ).toBeVisible();
  expect(inProgress.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("link", { name: "View all events" })).toBeNull();
});

test("counts use the selected tournament and the empty message disappears when events exist", async () => {
  mocks.params.set("tournamentId", "7");
  mocks.get.mockImplementation(async (id: number) => ({
    ...savedTournament,
    tournamentId: id,
    name: id === 7 ? savedTournament.name : "Another tournament",
  }));
  mocks.fetch.mockImplementation(async (url) => {
    switch (url) {
      case "/api/tournaments/8/competitors":
        return Response.json([
          {
            registrationId: 1,
            tournamentId: 8,
            firstName: "Sam",
            lastName: "Lee",
          },
          {
            registrationId: 2,
            tournamentId: 8,
            firstName: "Alex",
            lastName: "Lee",
          },
        ]);
      case "/api/tournaments/8/events":
        return Response.json([
          {
            eventId: 1,
            tournamentId: 8,
            name: "Forms",
            judgeCount: 3,
            entryCount: 2,
            ring: {
              ringId: 1,
              tournamentId: 8,
              name: "Ring 1",
              location: null,
            },
            status: "IN_PROGRESS",
            resultState: "DRAFT",
            scorekeeperId: 5,
          },
          {
            eventId: 2,
            tournamentId: 8,
            name: "Weapons",
            judgeCount: 3,
            entryCount: 1,
            ring: null,
            status: "FINISHED",
            resultState: "PUBLISHED",
            scorekeeperId: 5,
          },
          {
            eventId: 3,
            tournamentId: 8,
            name: "Sparring",
            judgeCount: 3,
            entryCount: 2,
            ring: null,
            status: "FINISHED",
            resultState: "DRAFT",
            scorekeeperId: null,
          },
        ]);
      case "/api/tournaments/8/events/1/scores":
        return Response.json(
          [1, 2, 3, 1].map((judgeChairNumber, index) => ({
            eventId: 1,
            eventEntryId: index < 3 ? 1 : 2,
            registrationId: index < 3 ? 1 : 2,
            judgeChairNumber,
            score: 9,
          })),
        );
      case "/api/users":
        return Response.json([
          {
            id: 5,
            firstName: "Sam",
            lastName: "Keeper",
            email: "sam@example.com",
            accountRole: "scorekeeper",
            permissions: [],
            createdAt: "2026-01-01T00:00:00Z",
          },
        ]);
      case "/api/tournaments/8/rings":
        return Response.json(
          [1, 2, 3].map((ringId) => ({
            ringId,
            tournamentId: 8,
            name: `Ring ${ringId}`,
            location: null,
          })),
        );
      default:
        return Response.json([]);
    }
  });
  const { rerender } = setup();
  expect(await screen.findByText("No events are in progress.")).toBeVisible();

  mocks.params.set("tournamentId", "8");
  rerender(<OverviewWorkspace />);
  expect(
    await screen.findByRole("heading", { name: "Another tournament" }),
  ).toBeVisible();
  await screen.findByRole("heading", { name: "Events in progress" });
  expect(
    screen.getAllByRole("definition").map((item) => item.textContent),
  ).toEqual(["2", "3", "3"]);
  expect(screen.queryByText("No events are in progress.")).toBeNull();
  const forms = screen.getByRole("link", { name: "Open Event Forms" });
  expect(forms).toBeVisible();
  expect(forms).toHaveAttribute("href", "/events/1?tournamentId=8");
  // The count and unit are styled apart, so check the label as a whole.
  await waitFor(() =>
    expect(forms).toHaveAccessibleDescription(
      "Ring 1, Scorekeeper Sam Keeper, 2 competitors 4 / 6 scores",
    ),
  );
  const seeAll = new URL(
    screen
      .getByRole("link", { name: "See all active events" })
      .getAttribute("href")!,
    "http://localhost",
  );
  expect(seeAll.pathname).toBe("/events");
  expect(seeAll.searchParams.get("status")).toBe("in-progress");
  expect(seeAll.searchParams.get("tournamentId")).toBe("8");

  const completed = within(
    screen.getByRole("region", { name: "Completed events" }),
  );
  expect(completed.getByText("Showing 2 of 2")).toBeVisible();
  expect(completed.queryByText("Forms")).toBeNull();
  expect(
    completed.getByRole("link", { name: "Open Event Weapons" }),
  ).toHaveAccessibleDescription(
    "No ring, Scorekeeper Sam Keeper, 1 competitor Posted",
  );
  expect(
    completed.getByRole("link", { name: "Open Event Sparring" }),
  ).toHaveAccessibleDescription(
    "No ring, No scorekeeper, 2 competitors Not posted",
  );
  // Completed events open their results, posted or not.
  for (const name of ["Weapons", "Sparring"]) {
    const href = completed
      .getByRole("link", { name: `Open Event ${name}` })
      .getAttribute("href")!;
    expect(href).toMatch(/^\/events\/\d+\/results\?tournamentId=8$/);
  }
  const seeCompleted = new URL(
    completed
      .getByRole("link", { name: "See all completed events" })
      .getAttribute("href")!,
    "http://localhost",
  );
  expect(seeCompleted.searchParams.get("status")).toBe("finished");
  expect(seeCompleted.searchParams.get("tournamentId")).toBe("8");
  // Finished events show their posted state, so their scores aren't fetched.
  expect(mocks.fetch).not.toHaveBeenCalledWith(
    "/api/tournaments/8/events/2/scores",
    expect.anything(),
  );

  expect(
    screen.getByRole("button", { name: "Close Tournament" }),
  ).toBeDisabled();
  expect(screen.getByText(/2 events have unposted results/)).toBeVisible();
});

test("a failed event request offers retry without showing a false empty state", async () => {
  mocks.params.set("tournamentId", "7");
  let eventsUnavailable = true;
  mocks.fetch.mockImplementation(async (url) => {
    if (url.endsWith("/events") && eventsUnavailable) {
      return Response.json({ code: "API_UNAVAILABLE" }, { status: 504 });
    }
    return Response.json([]);
  });
  setup();
  const error = await screen.findByRole("alert");
  expect(error).toBeVisible();
  expect(screen.queryByText("No events are in progress.")).toBeNull();
  expect(screen.queryByRole("definition")).not.toBeInTheDocument();

  eventsUnavailable = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No events are in progress.")).toBeVisible();
});

test("the form surfaces validation errors and focuses the first invalid field", async () => {
  setup();
  const { dialog, user } = await openCreationDialog();
  await user.click(dialog.getByRole("button", { name: "Save Tournament" }));

  expect(dialog.getByText("Enter a tournament name.")).toBeVisible();
  expect(dialog.getByText("Choose a start time.")).toBeVisible();
  expect(dialog.getByLabelText("Tournament Name")).toHaveFocus();

  enterTournament(dialog);
  fireEvent.change(dialog.getByLabelText("Start Date"), {
    target: { value: "2026-03-08" },
  });
  fireEvent.change(dialog.getByLabelText("Start Time"), {
    target: { value: "02:30" },
  });
  await user.click(dialog.getByRole("button", { name: "Save Tournament" }));
  expect(dialog.getByText(/clocks move forward/)).toBeVisible();
  expect(dialog.getByLabelText("Start Time")).toHaveFocus();
  expect(mocks.create).not.toHaveBeenCalled();
});

test("API field errors preserve the draft and allow retry", async () => {
  mocks.create
    .mockRejectedValueOnce(
      new ApiError("INVALID_INPUT", 400, undefined, [
        { field: "venue", message: "Enter a different venue." },
        { field: "startTimestamp", message: "Choose a later start." },
      ]),
    )
    .mockResolvedValueOnce(savedTournament);
  setup();
  const { dialog, user } = await openCreationDialog();
  enterTournament(dialog);

  await user.click(dialog.getByRole("button", { name: "Save Tournament" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Check the highlighted fields.",
  );
  expect(dialog.getByLabelText("Venue")).toHaveAccessibleDescription(
    "Enter a different venue.",
  );
  expect(dialog.getByLabelText("Start Date")).toHaveAccessibleDescription(
    "Choose a later start.",
  );
  expect(dialog.getByLabelText("Tournament Name")).toHaveValue(
    " New tournament ",
  );
  expect(mocks.replace).not.toHaveBeenCalled();

  await user.click(dialog.getByRole("button", { name: "Save Tournament" }));
  await waitFor(() => expect(mocks.replace).toHaveBeenCalledOnce());
  expect(mocks.create).toHaveBeenCalledTimes(2);
});

test("an invalid creation response leaves the form open and keeps the draft", async () => {
  mocks.create.mockResolvedValue({ ...savedTournament, tournamentId: 0 });
  setup();
  const { dialog, user } = await openCreationDialog();
  enterTournament(dialog);
  await user.click(dialog.getByRole("button", { name: "Save Tournament" }));

  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Unexpected response.",
  );
  expect(dialog.getByLabelText("Tournament Name")).toHaveValue(
    " New tournament ",
  );
  expect(mocks.replace).not.toHaveBeenCalled();
});

test("creation submits once and selects the returned tournament on Overview", async () => {
  let finish!: (value: typeof savedTournament) => void;
  mocks.create.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { client, rerender } = setup();
  const { dialog, user } = await openCreationDialog();
  enterTournament(dialog);
  expect(dialog.getByText(/Time zone:.*UTC-05:00/)).toBeVisible();

  const save = dialog.getByRole("button", { name: "Save Tournament" });
  fireEvent.click(save);
  fireEvent.click(save);
  expect(await dialog.findByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Close dialog" })).toBeDisabled();
  await user.keyboard("{Escape}");
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(mocks.create).toHaveBeenCalledExactlyOnceWith({
    name: "New tournament",
    venue: "Gym",
    startTimestamp: "2026-11-15T10:00:00-05:00",
  });

  await act(async () => finish(savedTournament));
  expect(mocks.replace).toHaveBeenCalledExactlyOnceWith(
    "/overview?view=compact&tournamentId=7",
    { scroll: false },
  );
  expect(client.getQueryState(tournamentKeys.list)?.isInvalidated).toBe(true);
  expect(mocks.list).toHaveBeenCalledOnce();

  mocks.params.set("tournamentId", "7");
  rerender(<OverviewWorkspace />);
  expect(
    await screen.findByRole("heading", { name: savedTournament.name }),
  ).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("the dialog shows the time zone offset on the selected date", async () => {
  setup();
  const { dialog } = await openCreationDialog();
  enterTournament(dialog);
  expect(dialog.getByText(/America\/New_York.*UTC-05:00/)).toBeVisible();
  fireEvent.change(dialog.getByLabelText("Start Date"), {
    target: { value: "2026-07-15" },
  });
  expect(dialog.getByText(/America\/New_York.*UTC-04:00/)).toBeVisible();
});

test.each([
  ["TOURNAMENT_SAVE_FAILED", 500, "The tournament wasn’t saved."],
  [
    "CONNECTION_ERROR",
    undefined,
    "We couldn’t confirm the tournament was saved.",
  ],
  ["INVALID_CSRF", 403, "Please try again."],
  ["FORBIDDEN", 403, "Access denied."],
] as const)(
  "a %s failure keeps the draft and allows another attempt",
  async (code, status, message) => {
    mocks.create.mockRejectedValueOnce(new ApiError(code, status));
    setup();
    const { dialog, user } = await openCreationDialog();
    enterTournament(dialog);

    const save = dialog.getByRole("button", { name: "Save Tournament" });
    await user.click(save);
    expect(await dialog.findByRole("alert")).toHaveTextContent(message);
    expect(dialog.getByLabelText("Tournament Name")).toHaveValue(
      " New tournament ",
    );
    expect(dialog.getByLabelText("Venue")).toHaveValue(" Gym ");
    expect(dialog.getByLabelText("Start Date")).toHaveValue("2026-11-15");
    expect(dialog.getByLabelText("Start Time")).toHaveValue("10:00");
    expect(save).toBeEnabled();
    expect(mocks.replace).not.toHaveBeenCalled();
  },
);

test("a session that expires during creation returns to sign-in", async () => {
  const replace = stubLocationReplace();
  mocks.create.mockRejectedValueOnce(new ApiError("UNAUTHENTICATED", 401));
  setup();
  const { dialog, user } = await openCreationDialog();
  enterTournament(dialog);

  await user.click(dialog.getByRole("button", { name: "Save Tournament" }));
  await waitFor(() =>
    expect(replace).toHaveBeenCalledExactlyOnceWith("/login?reason=expired"),
  );
  expect(mocks.replace).not.toHaveBeenCalled();
});
