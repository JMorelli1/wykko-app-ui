import CompetitorsPage from "@/app/(protected)/(admin)/competitors/page";
import { ApiError } from "@/lib/api/errors";
import { competitorKeys } from "@/lib/competitors/queries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  role: "admin",
  params: new URLSearchParams("tournamentId=3"),
  replace: vi.fn(),
  tournaments: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => mocks.params,
  usePathname: () => "/competitors",
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => ({
    list: mocks.tournaments,
    get: async (id: number) => ({
      tournamentId: id,
      name: "Pinecrest Fall Tournament",
    }),
  }),
}));
let queryClient: QueryClient;
function render(node: ReactNode) {
  const client = queryClient;
  return rtlRender(node, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
vi.mock("@/components/Session", () => ({
  useSession: () => ({ account: { accountRole: mocks.role }, status: "ready" }),
}));
vi.mock("@/lib/competitors/client", async (original) => ({
  ...(await original<typeof import("@/lib/competitors/client")>()),
  createCompetitorClient: () => ({
    tournaments: mocks.tournaments,
    list: mocks.list,
    get: mocks.get,
    create: mocks.create,
    update: mocks.update,
    remove: mocks.remove,
  }),
}));
const casey = {
  registrationId: 9,
  tournamentId: 3,
  firstName: "Casey",
  lastName: "Brooks",
  email: "casey@example.com",
};
const jordan = {
  registrationId: 10,
  tournamentId: 3,
  firstName: "Jordan",
  lastName: "Lee",
  email: "jordan@example.com",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.role = "admin";
  mocks.params = new URLSearchParams("tournamentId=3");
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000 },
      mutations: { retry: false },
    },
  });
  mocks.tournaments.mockResolvedValue([
    { tournamentId: 3, name: "Pinecrest Fall Tournament" },
  ]);
  let roster = [casey, jordan];
  mocks.list.mockImplementation(async () => [...roster]);
  mocks.get.mockImplementation(async (_tid, id) => (id === 9 ? casey : jordan));
  mocks.create.mockImplementation(async (_id, input) => {
    const created = { ...casey, ...input, registrationId: 11 };
    roster = [...roster, created];
    return created;
  });
  mocks.update.mockImplementation(async (_id, registrationId, input) => {
    const updated = { ...casey, ...input };
    roster = roster.map((entry) =>
      entry.registrationId === registrationId ? updated : entry,
    );
    return updated;
  });
  mocks.remove.mockImplementation(async (_id, registrationId) => {
    roster = roster.filter((entry) => entry.registrationId !== registrationId);
  });
});
async function ready() {
  render(<CompetitorsPage />);
  await screen.findByText("Casey Brooks");
}

function openRegistration() {
  fireEvent.click(screen.getByRole("button", { name: "Register Competitor" }));
}

describe("competitor roster and forms", () => {
  test("uses the query tournament instead of the newest tournament", async () => {
    mocks.params = new URLSearchParams("tournamentId=7");
    await ready();
    expect(mocks.list).toHaveBeenCalledWith(7);
    expect(mocks.tournaments).not.toHaveBeenCalled();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
  test("loads the selected tournament and its saved values", async () => {
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Edit Casey Brooks" }));
    expect(await screen.findByDisplayValue("Casey")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Brooks")).toBeVisible();
    expect(screen.queryByText("casey@example.com")).not.toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith(3);
  });
  test("rejects invalid registration input without a request", async () => {
    await ready();
    openRegistration();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByText("Register competitor", {
        selector: "button",
      }),
    );
    expect(screen.getByText("First name is required.")).toBeInTheDocument();
    expect(screen.getByText("Last name is required.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "First name" })).toHaveFocus();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  test("registers a walk-in and updates roster with response values", async () => {
    await ready();
    openRegistration();
    fireEvent.change(screen.getByRole("textbox", { name: /First name/ }), {
      target: { value: "  Taylor  " },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Last name/ }), {
      target: { value: "  Chen  " },
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByText("Register competitor", {
        selector: "button",
      }),
    );
    expect(await screen.findByText("Taylor Chen")).toBeInTheDocument();
    expect(mocks.create).toHaveBeenCalledWith(3, {
      firstName: "Taylor",
      lastName: "Chen",
    });
  });
  test("registration form never asks for email", async () => {
    await ready();
    openRegistration();
    expect(
      screen.queryByRole("textbox", { name: /Email address/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: /First name/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: /Last name/ }),
    ).toBeInTheDocument();
  });
  test("canceling registration discards the draft", async () => {
    await ready();
    openRegistration();
    fireEvent.change(screen.getByRole("textbox", { name: "First name" }), {
      target: { value: "Draft" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
    openRegistration();
    expect(screen.getByRole("textbox", { name: "First name" })).toHaveValue("");
  });
  test("edits fetched registration and uses returned saved values", async () => {
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Edit Casey Brooks" }));
    await screen.findByRole("textbox", { name: /Last name/ });
    fireEvent.change(screen.getByRole("textbox", { name: /Last name/ }), {
      target: { value: "Reed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save competitor" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(3, 9, {
        firstName: "Casey",
        lastName: "Reed",
      }),
    );
    expect(await screen.findByText("Casey Reed")).toBeInTheDocument();
  });
  test("delete identifies the selected registration; cancel does not delete", async () => {
    await ready();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Casey Brooks" }),
    );
    expect(
      await within(screen.getByRole("dialog")).findByText("Casey Brooks"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Casey Brooks" }),
    );
    const confirm = screen.getByRole("button", { name: "Confirm deletion" });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith(3, 9));
    await waitFor(() =>
      expect(screen.queryByText("Casey Brooks")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Jordan Lee")).toBeInTheDocument();
  });
  test("failed deletion keeps competitor and displays API refusal", async () => {
    mocks.remove.mockRejectedValue(
      new ApiError("DELETE_BLOCKED", 409, "Scores have already been posted."),
    );
    await ready();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Casey Brooks" }),
    );
    const confirm = screen.getByRole("button", { name: "Confirm deletion" });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    expect(
      await screen.findByText("Scores have already been posted."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Casey Brooks")).not.toHaveLength(0);
  });
  test("failed save preserves form input and displays server validation", async () => {
    mocks.create.mockRejectedValue(
      new ApiError("INVALID_INPUT", 400, "Invalid input", [
        { field: "firstName", message: "Please correct the first name." },
      ]),
    );
    await ready();
    openRegistration();
    fireEvent.change(screen.getByRole("textbox", { name: /First name/ }), {
      target: { value: "Taylor" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Last name/ }), {
      target: { value: "Chen" },
    });
    fireEvent.click(
      within(screen.getByRole("dialog")).getByText("Register competitor", {
        selector: "button",
      }),
    );
    expect(
      await screen.findByText("Please correct the first name."),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /First name/ })).toHaveValue(
      "Taylor",
    );
  });
  test("renders empty, not found, and denied screens", async () => {
    mocks.list.mockResolvedValue([]);
    render(<CompetitorsPage />);
    expect(
      await screen.findByText(/No competitors registered yet/),
    ).toBeInTheDocument();
  });
  test("loading and an API not-found state are shown", async () => {
    let reject!: (error: unknown) => void;
    mocks.list.mockImplementation(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail;
        }),
    );
    render(<CompetitorsPage />);
    expect(
      await screen.findByText("Loading registered competitors…"),
    ).toBeInTheDocument();
    reject(new ApiError("TOURNAMENT_NOT_FOUND", 404, "Tournament not found"));
    expect(
      await screen.findByText("Tournament or registration not found."),
    ).toBeInTheDocument();
  });
  test("pending deletion cannot be submitted twice", async () => {
    let finish!: () => void;
    mocks.remove.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    await ready();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Casey Brooks" }),
    );
    const confirm = await screen.findByRole("button", {
      name: "Confirm deletion",
    });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    await act(async () => finish());
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});

test("resolves the newest tournament when none is active and preserves unrelated query parameters", async () => {
  mocks.params = new URLSearchParams("view=compact");
  mocks.tournaments.mockResolvedValue([
    {
      tournamentId: 3,
      name: "Earlier",
      startTimestamp: "2026-04-11T14:00:00Z",
      status: "CLOSED",
    },
    {
      tournamentId: 7,
      name: "Newest",
      startTimestamp: "2026-10-24T15:00:00Z",
      status: "SETUP",
    },
  ]);
  render(<CompetitorsPage />);
  await waitFor(() =>
    expect(mocks.replace).toHaveBeenCalledWith(
      "/competitors?view=compact&tournamentId=7",
      { scroll: false },
    ),
  );
  expect(mocks.list).not.toHaveBeenCalled();
});

test("resolves the active tournament ahead of a newer one", async () => {
  mocks.params = new URLSearchParams();
  mocks.tournaments.mockResolvedValue([
    {
      tournamentId: 7,
      name: "Newest",
      startTimestamp: "2026-10-24T15:00:00Z",
      status: "SETUP",
    },
    {
      tournamentId: 3,
      name: "Running now",
      startTimestamp: "2026-04-11T14:00:00Z",
      status: "ACTIVE",
    },
  ]);
  render(<CompetitorsPage />);
  await waitFor(() =>
    expect(mocks.replace).toHaveBeenCalledWith("/competitors?tournamentId=3", {
      scroll: false,
    }),
  );
});

test("shows setup guidance when no tournaments exist", async () => {
  mocks.params = new URLSearchParams();
  mocks.tournaments.mockResolvedValue([]);
  render(<CompetitorsPage />);
  await screen.findByText(/No tournaments yet/);
  expect(mocks.replace).not.toHaveBeenCalled();
  expect(mocks.list).not.toHaveBeenCalled();
});

test("invalid query IDs do not fall back to another tournament", () => {
  mocks.params = new URLSearchParams("tournamentId=invalid");
  render(<CompetitorsPage />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Invalid tournament link",
  );
  expect(mocks.list).not.toHaveBeenCalled();
  expect(mocks.tournaments).not.toHaveBeenCalled();
});

test("initial roster errors retry through the boundary without losing the heading", async () => {
  mocks.list.mockRejectedValueOnce(
    new ApiError("UNAVAILABLE", 500, "Roster unavailable"),
  );
  render(<CompetitorsPage />);
  await screen.findByText("Roster unavailable");
  expect(screen.getByRole("heading", { name: "Competitors" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Casey Brooks");
});

test("the header refresh targets the selected tournament and preserves the roster on failure", async () => {
  mocks.params = new URLSearchParams("tournamentId=7");
  await ready();
  let rejectRefresh!: (error: Error) => void;
  mocks.list.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        rejectRefresh = reject;
      }),
  );

  fireEvent.click(screen.getByRole("button", { name: "Refresh roster" }));
  expect(
    await screen.findByRole("button", { name: "Refreshing roster…" }),
  ).toBeDisabled();
  expect(mocks.list).toHaveBeenLastCalledWith(7);
  expect(screen.getByText("Casey Brooks")).toBeVisible();

  rejectRefresh(new ApiError("UNAVAILABLE", 500, "Refresh failed"));
  await screen.findByText(/Could not refresh roster/);
  expect(screen.getByText("Casey Brooks")).toBeVisible();
  expect(screen.getByRole("button", { name: "Refresh roster" })).toBeEnabled();
});

test("switching the URL closes a pending edit dialog and cannot reopen it", async () => {
  let complete!: (value: typeof casey) => void;
  mocks.get.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const view = render(<CompetitorsPage />);
  await screen.findByText("Casey Brooks");
  fireEvent.click(screen.getByRole("button", { name: "Edit Casey Brooks" }));
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(screen.getByText("Loading competitor details…")).toBeVisible();
  mocks.params = new URLSearchParams("tournamentId=7");
  mocks.list.mockResolvedValue([{ ...jordan, tournamentId: 7 }]);
  view.rerender(<CompetitorsPage />);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await act(async () => complete(casey));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByText("Casey Brooks")).not.toBeInTheDocument();
  expect(mocks.list).toHaveBeenCalledWith(7);
});

test("a mutation submitted in another tournament cannot change the new workspace", async () => {
  let complete!: (value: typeof casey) => void;
  mocks.create.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const view = render(<CompetitorsPage />);
  await screen.findByText("Casey Brooks");
  openRegistration();
  fireEvent.change(screen.getByRole("textbox", { name: /First name/ }), {
    target: { value: "Taylor" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: /Last name/ }), {
    target: { value: "Chen" },
  });
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Register competitor",
    }),
  );
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  mocks.params = new URLSearchParams("tournamentId=7");
  mocks.list.mockResolvedValue([{ ...jordan, tournamentId: 7 }]);
  view.rerender(<CompetitorsPage />);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await act(async () =>
    complete({ ...casey, firstName: "Taylor", lastName: "Chen" }),
  );
  expect(
    screen.queryByText("Competitor registered successfully."),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("Taylor Chen")).not.toBeInTheDocument();
  expect(mocks.create.mock.calls[0][0]).toBe(3);
});

test("keeps the edit dialog open during loading, failure, and retry", async () => {
  mocks.get.mockRejectedValueOnce(new Error("Details unavailable"));
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Edit Casey Brooks" }));
  const dialog = screen.getByRole("dialog", { name: "Edit competitor" });
  expect(within(dialog).getByText("Loading competitor details…")).toBeVisible();
  const edit = within(dialog).getByRole("button", {
    name: "Save competitor",
  });
  expect(edit).toBeDisabled();
  fireEvent.click(
    await within(dialog).findByRole("button", { name: "Try again" }),
  );
  await waitFor(() => expect(edit).toBeEnabled());
  expect(screen.getByRole("dialog")).toBe(dialog);
});

test("keeps an edit draft after a refresh failure and submits it only once", async () => {
  const user = userEvent.setup();
  let finish!: (value: typeof casey) => void;
  mocks.update.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await ready();
  await user.click(screen.getByRole("button", { name: "Edit Casey Brooks" }));
  const dialog = screen.getByRole("dialog", { name: "Edit competitor" });
  const lastName = await within(dialog).findByRole("textbox", {
    name: "Last name",
  });
  expect(lastName).toHaveValue("Brooks");
  await user.clear(lastName);
  await user.type(lastName, "Reed");
  mocks.get.mockRejectedValueOnce(new Error("Refresh failed"));
  await act(async () => {
    await queryClient.invalidateQueries({
      queryKey: competitorKeys.detail(3, 9),
    });
  });
  expect(await within(dialog).findByText("Refresh failed")).toBeVisible();
  expect(lastName).toHaveValue("Reed");
  const save = within(dialog).getByRole("button", { name: "Save competitor" });
  fireEvent.click(save);
  fireEvent.click(save);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
  expect(mocks.update).toHaveBeenCalledExactlyOnceWith(3, 9, {
    firstName: "Casey",
    lastName: "Reed",
  });
  expect(
    within(dialog).getByRole("button", { name: "Saving…" }),
  ).toBeDisabled();
  await act(async () => finish({ ...casey, lastName: "Reed" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
