import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import WorkspaceOverview from "@/components/Workspace/WorkspaceOverview";
import { TournamentError } from "@/lib/tournaments/errors";
import { tournamentKeys } from "@/lib/tournaments/queries";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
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
  SessionBoundary: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/PageLayout", () => ({
  PageLayout: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
}));
vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => ({
    create: mocks.create,
    get: mocks.get,
    list: mocks.list,
  }),
}));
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
});

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(<WorkspaceOverview />, {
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

test("an explicitly selected tournament shows its name and skips empty-state creation", async () => {
  mocks.params.set("tournamentId", "7");
  setup();
  expect(
    await screen.findByRole("heading", { name: savedTournament.name }),
  ).toBeVisible();
  expect(mocks.get).toHaveBeenCalledWith(7);
  expect(mocks.list).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: "Create Tournament" }),
  ).not.toBeInTheDocument();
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
      new TournamentError("INVALID_INPUT", 400, [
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
  rerender(<WorkspaceOverview />);
  expect(
    await screen.findByRole("heading", { name: savedTournament.name }),
  ).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
