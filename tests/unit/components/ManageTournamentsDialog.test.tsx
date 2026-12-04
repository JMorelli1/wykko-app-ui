import { ManageTournamentsDialog } from "@/components/ManageTournamentsDialog";
import { ApiError } from "@/lib/api/errors";
import type { Tournament } from "@/lib/tournaments/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  activate: vi.fn(),
  create: vi.fn(),
  download: vi.fn(),
  pathname: "/overview",
  params: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useSearchParams: () => mocks.params,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => ({
    list: mocks.list,
    activate: mocks.activate,
    create: mocks.create,
  }),
}));
vi.mock("@/lib/tournaments/export", () => ({
  downloadTournamentResults: mocks.download,
}));
vi.mock("@/lib/tournaments/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "America/New_York",
}));

const tournament = (
  tournamentId: number,
  name: string,
  status: Tournament["status"],
  startTimestamp = "2026-10-24T15:00:00Z",
): Tournament => ({
  tournamentId,
  name,
  venue: "Pinecrest Community Center",
  startTimestamp,
  status,
});

const spring = tournament(1, "Spring Open", "CLOSED", "2026-04-11T14:00:00Z");
const fall = tournament(2, "Fall Classic", "SETUP");
const winter = tournament(3, "Winter Cup", "SETUP", "2026-12-12T15:00:00Z");
const summer = tournament(4, "Summer Games", "ACTIVE", "2026-07-18T14:00:00Z");

function renderDialog(onClose = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ManageTournamentsDialog onClose={onClose} />
    </QueryClientProvider>,
  );
  return { onClose };
}

const row = (name: string) =>
  screen.getByText(name).closest("li") as HTMLElement;

beforeEach(() => {
  mocks.list.mockReset();
  mocks.activate.mockReset();
  mocks.create.mockReset();
  mocks.pathname = "/overview";
  mocks.params = new URLSearchParams();
  mocks.download.mockReset();
});

test("lists tournaments active first, with each status and its action", async () => {
  mocks.list.mockResolvedValue([spring, fall, summer, winter]);
  renderDialog();

  const items = await screen.findAllByRole("listitem");
  expect(items.map((item) => item.querySelector("a")?.textContent)).toEqual([
    "Summer Games",
    "Winter Cup",
    "Fall Classic",
    "Spring Open",
  ]);

  expect(within(row("Summer Games")).getByText("Active")).toBeInTheDocument();
  expect(within(row("Summer Games")).queryByRole("button")).toBeNull();

  expect(within(row("Fall Classic")).getByText("Setup")).toBeInTheDocument();
  expect(
    within(row("Fall Classic")).getByRole("button", { name: "Make active" }),
  ).toBeDisabled();

  expect(within(row("Spring Open")).getByText("Closed")).toBeInTheDocument();
  expect(
    within(row("Spring Open")).getByRole("button", { name: "Export results" }),
  ).toBeEnabled();

  expect(
    screen.getByText(/Close Summer Games before activating another tournament/),
  ).toBeInTheDocument();
});

test("activates a setup tournament and disables the others", async () => {
  mocks.list.mockResolvedValueOnce([fall, winter]);
  mocks.activate.mockResolvedValue({ ...fall, status: "ACTIVE" });
  mocks.list.mockResolvedValue([{ ...fall, status: "ACTIVE" }, winter]);
  renderDialog();

  const button = await within(
    await waitFor(() => row("Fall Classic")),
  ).findByRole("button", { name: "Make active" });
  expect(button).toBeEnabled();
  await userEvent.click(button);

  expect(mocks.activate).toHaveBeenCalledWith(2);
  await waitFor(() =>
    expect(within(row("Fall Classic")).getByText("Active")).toBeInTheDocument(),
  );
  expect(within(row("Fall Classic")).queryByRole("button")).toBeNull();
  expect(
    within(row("Winter Cup")).getByRole("button", { name: "Make active" }),
  ).toBeDisabled();
});

test("shows the conflict when another tournament became active elsewhere", async () => {
  mocks.list.mockResolvedValue([fall]);
  mocks.activate.mockRejectedValue(
    new ApiError("ACTIVE_TOURNAMENT_EXISTS", 409),
  );
  renderDialog();

  await userEvent.click(
    await screen.findByRole("button", { name: "Make active" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Another tournament is already active.",
  );
  expect(mocks.list).toHaveBeenCalledTimes(2);
});

test("exports the results of a closed tournament", async () => {
  mocks.list.mockResolvedValue([spring]);
  mocks.download.mockResolvedValue(undefined);
  renderDialog();

  await userEvent.click(
    await screen.findByRole("button", { name: "Export results" }),
  );
  expect(mocks.download).toHaveBeenCalledWith(1);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Export results" }),
    ).toBeEnabled(),
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

test("explains a failed export", async () => {
  mocks.list.mockResolvedValue([spring]);
  mocks.download.mockRejectedValue(new ApiError("CONNECTION_ERROR"));
  renderDialog();

  await userEvent.click(
    await screen.findByRole("button", { name: "Export results" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to export results.",
  );
});

test("offers a retry when the list cannot load", async () => {
  mocks.list.mockRejectedValueOnce(new ApiError("CONNECTION_ERROR"));
  mocks.list.mockResolvedValue([spring]);
  renderDialog();

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to load tournaments.",
  );
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Spring Open")).toBeInTheDocument();
});

test("closes from the footer", async () => {
  mocks.list.mockResolvedValue([]);
  const { onClose } = renderDialog();
  expect(
    await screen.findByText("No tournaments have been created yet."),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onClose).toHaveBeenCalled();
});

test("creates a tournament and returns to the list with it in setup", async () => {
  const created = tournament(5, "Autumn Invitational", "SETUP");
  mocks.list.mockResolvedValueOnce([spring]);
  mocks.list.mockResolvedValue([created, spring]);
  mocks.create.mockResolvedValue(created);
  renderDialog();

  await userEvent.click(
    await screen.findByRole("button", { name: "Create tournament" }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Create tournament" }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Tournament Name"), {
    target: { value: "Autumn Invitational" },
  });
  fireEvent.change(screen.getByLabelText("Venue"), {
    target: { value: "Pinecrest Community Center" },
  });
  fireEvent.change(screen.getByLabelText("Start Date"), {
    target: { value: "2026-10-24" },
  });
  fireEvent.change(screen.getByLabelText("Start Time"), {
    target: { value: "11:00" },
  });
  await userEvent.click(
    screen.getByRole("button", { name: "Save Tournament" }),
  );

  expect(mocks.create).toHaveBeenCalledWith({
    name: "Autumn Invitational",
    venue: "Pinecrest Community Center",
    startTimestamp: "2026-10-24T11:00:00-04:00",
  });
  expect(
    await screen.findByRole("dialog", { name: "Manage tournaments" }),
  ).toBeInTheDocument();
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Autumn Invitational created.",
  );
  await waitFor(() =>
    expect(
      within(row("Autumn Invitational")).getByRole("button", {
        name: "Make active",
      }),
    ).toBeEnabled(),
  );
});

test("cancelling creation goes back to the list", async () => {
  mocks.list.mockResolvedValue([spring]);
  const { onClose } = renderDialog();

  await userEvent.click(
    await screen.findByRole("button", { name: "Create tournament" }),
  );
  await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(
    await screen.findByRole("dialog", { name: "Manage tournaments" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Spring Open")).toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
});

test("each tournament name opens that tournament in the current section", async () => {
  mocks.pathname = "/events/41/results";
  mocks.params = new URLSearchParams("tournamentId=4&view=compact");
  mocks.list.mockResolvedValue([spring, summer]);
  renderDialog();

  const summerLink = await screen.findByRole("link", { name: "Summer Games" });
  expect(summerLink).toHaveAttribute("href", "/events?tournamentId=4");
  expect(summerLink).toHaveAttribute("aria-current", "true");
  expect(within(row("Summer Games")).getByText("Viewing")).toBeInTheDocument();

  const springLink = screen.getByRole("link", { name: "Spring Open" });
  expect(springLink).toHaveAttribute("href", "/events?tournamentId=1");
  expect(springLink).not.toHaveAttribute("aria-current");
  expect(within(row("Spring Open")).queryByText("Viewing")).toBeNull();
});

test("outside an admin section a tournament opens on its Overview", async () => {
  mocks.pathname = "/";
  mocks.list.mockResolvedValue([spring]);
  renderDialog();
  expect(
    await screen.findByRole("link", { name: "Spring Open" }),
  ).toHaveAttribute("href", "/overview?tournamentId=1");
});
