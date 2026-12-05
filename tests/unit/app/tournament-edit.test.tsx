import { OverviewWorkspace } from "@/app/(protected)/(admin)/overview/_components/OverviewWorkspace";
import { ApiError } from "@/lib/api/errors";
import type { Tournament } from "@/lib/tournaments/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  edit: vi.fn(),
  get: vi.fn(),
  list: vi.fn(),
  listRings: vi.fn(),
  fetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/overview",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tournamentId=7"),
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
      edit: mocks.edit,
      get: mocks.get,
      list: mocks.list,
      listRings: mocks.listRings,
    }),
  };
});
vi.mock("@/lib/tournaments/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "America/New_York",
}));

const tournament: Tournament = {
  tournamentId: 7,
  name: "Pinecrest Fall Tournament",
  venue: "Pinecrest Community Center",
  // 11:00 EDT
  startTimestamp: "2026-10-24T15:00:00Z",
  status: "ACTIVE",
};

function renderOverview() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Suspense fallback={<p>Loading…</p>}>
        <OverviewWorkspace />
      </Suspense>
    </QueryClientProvider>,
  );
}

async function openEditDialog() {
  const user = userEvent.setup();
  renderOverview();
  const trigger = await screen.findByRole("button", {
    name: "Edit Tournament",
  });
  expect(trigger).toBeEnabled();
  await user.click(trigger);
  const dialog = within(
    screen.getByRole("dialog", { name: "Edit tournament" }),
  );
  return { user, trigger, dialog };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.list.mockResolvedValue([tournament]);
  mocks.get.mockResolvedValue(tournament);
  mocks.listRings.mockResolvedValue([]);
  mocks.fetch.mockImplementation(async () => Response.json([]));
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => vi.unstubAllGlobals());

describe("editing a tournament", () => {
  test("opens prefilled in the browser time zone with Save disabled until something changes", async () => {
    const { user, dialog } = await openEditDialog();

    expect(dialog.getByLabelText(/Tournament Name/)).toHaveValue(
      tournament.name,
    );
    expect(dialog.getByLabelText(/Venue/)).toHaveValue(tournament.venue);
    expect(dialog.getByLabelText(/Start Date/)).toHaveValue("2026-10-24");
    expect(dialog.getByLabelText(/Start Time/)).toHaveValue("11:00");

    const save = dialog.getByRole("button", { name: "Save Changes" });
    expect(save).toBeDisabled();
    await user.type(dialog.getByLabelText(/Venue/), " Gym");
    expect(save).toBeEnabled();
  });

  test("sends only the changed fields, closes and shows the saved details", async () => {
    const saved = {
      ...tournament,
      name: "Pinecrest Winter Tournament",
      startTimestamp: "2026-10-24T16:30:00Z",
    };
    let resolveEdit!: (value: Tournament) => void;
    mocks.edit.mockReturnValue(
      new Promise<Tournament>((resolve) => (resolveEdit = resolve)),
    );
    const { user, trigger, dialog } = await openEditDialog();

    const name = dialog.getByLabelText(/Tournament Name/);
    await user.clear(name);
    await user.type(name, "Pinecrest Winter Tournament");
    const time = dialog.getByLabelText(/Start Time/);
    await user.clear(time);
    await user.type(time, "12:30");
    await user.click(dialog.getByRole("button", { name: "Save Changes" }));

    expect(mocks.edit).toHaveBeenCalledExactlyOnceWith(7, {
      name: "Pinecrest Winter Tournament",
      startTimestamp: "2026-10-24T12:30:00-04:00",
    });
    expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();

    mocks.get.mockResolvedValue(saved);
    mocks.list.mockResolvedValue([saved]);
    await act(async () => resolveEdit(saved));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Pinecrest Winter Tournament" }),
    ).toBeVisible();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  test("shows API field errors and keeps the entries", async () => {
    mocks.edit.mockRejectedValue(
      new ApiError("INVALID_INPUT", 400, undefined, [
        { field: "venue", message: "Tournament venue must not be blank" },
      ]),
    );
    const { user, dialog } = await openEditDialog();

    await user.type(dialog.getByLabelText(/Venue/), " Annex");
    await user.click(dialog.getByRole("button", { name: "Save Changes" }));

    expect(
      await dialog.findByText("Tournament venue must not be blank"),
    ).toBeVisible();
    expect(dialog.getByText("Check the highlighted fields.")).toBeVisible();
    expect(dialog.getByLabelText(/Venue/)).toHaveValue(
      "Pinecrest Community Center Annex",
    );
  });

  test("cancelling sends nothing and returns focus to the button", async () => {
    const { user, trigger, dialog } = await openEditDialog();

    await user.type(dialog.getByLabelText(/Venue/), " Gym");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.edit).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
