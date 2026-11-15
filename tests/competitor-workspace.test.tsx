import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import CompetitorWorkspace from "@/components/Competitors/CompetitorWorkspace";
import { CompetitorApiError } from "@/lib/competitors/client";

const mocks = vi.hoisted(() => ({
  role: "admin",
  tournaments: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/components/Session", () => ({
  useSession: () => ({ account: { accountRole: mocks.role }, status: "ready" }),
}));
vi.mock("@/lib/competitors/client", async (original) => ({
  ...(await original<typeof import("@/lib/competitors/client")>()),
  competitorApi: {
    tournaments: mocks.tournaments,
    list: mocks.list,
    get: mocks.get,
    create: mocks.create,
    update: mocks.update,
    remove: mocks.remove,
  },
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
  mocks.tournaments.mockResolvedValue([
    { id: 3, name: "Pinecrest Fall Tournament" },
  ]);
  mocks.list.mockResolvedValue([casey, jordan]);
  mocks.get.mockImplementation(async (_tid, id) => (id === 9 ? casey : jordan));
  mocks.create.mockResolvedValue({
    registrationId: 11,
    tournamentId: 3,
    firstName: "Taylor",
    lastName: "Chen",
    email: null,
  });
  mocks.update.mockResolvedValue({ ...casey, lastName: "Reed" });
  mocks.remove.mockResolvedValue(undefined);
});
async function ready() {
  render(<CompetitorWorkspace />);
  await screen.findByText("Casey Brooks");
}

describe("competitor roster and forms", () => {
  test("loads the selected tournament and its saved values", async () => {
    await ready();
    expect(screen.getByText("Pinecrest Fall Tournament")).toBeInTheDocument();
    expect(screen.queryByText("casey@example.com")).not.toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledWith(3);
  });
  test("rejects invalid registration input without a request", async () => {
    await ready();
    fireEvent.click(screen.getByText("Register competitor / walk-in"));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByText("Register competitor", {
        selector: "button",
      }),
    );
    expect(screen.getByText("First name is required.")).toBeInTheDocument();
    expect(screen.getByText("Last name is required.")).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  test("registers a walk-in and updates roster with response values", async () => {
    await ready();
    fireEvent.click(screen.getByText("Register competitor / walk-in"));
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
    expect(await screen.findByText("Taylor Chen")).toBeInTheDocument();
    expect(mocks.create).toHaveBeenCalledWith(3, {
      firstName: "Taylor",
      lastName: "Chen",
    });
  });
  test("registration form never asks for email", async () => {
    await ready();
    fireEvent.click(screen.getByText("Register competitor / walk-in"));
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
  test("canceling registration makes no change", async () => {
    await ready();
    fireEvent.click(screen.getByText("Register competitor / walk-in"));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  test("edits fetched registration and uses returned saved values", async () => {
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Edit Casey Brooks" }));
    await screen.findByRole("dialog");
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
      within(screen.getByRole("dialog")).getByText("Casey Brooks"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Casey Brooks" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm deletion" }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith(3, 9));
    await waitFor(() =>
      expect(screen.queryByText("Casey Brooks")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Jordan Lee")).toBeInTheDocument();
  });
  test("failed deletion keeps competitor and displays API refusal", async () => {
    mocks.remove.mockRejectedValue(
      new CompetitorApiError(
        409,
        "DELETE_BLOCKED",
        "Scores have already been posted.",
      ),
    );
    await ready();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete Casey Brooks" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm deletion" }));
    expect(
      await screen.findByText("Scores have already been posted."),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Casey Brooks")).not.toHaveLength(0);
  });
  test("failed save preserves form input and displays server validation", async () => {
    mocks.create.mockRejectedValue(
      new CompetitorApiError(400, "INVALID_INPUT", "Invalid input", {
        firstName: "Please correct the first name.",
      }),
    );
    await ready();
    fireEvent.click(screen.getByText("Register competitor / walk-in"));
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
    render(<CompetitorWorkspace />);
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
    render(<CompetitorWorkspace />);
    expect(
      await screen.findByText("Loading registered competitors…"),
    ).toBeInTheDocument();
    reject(
      new CompetitorApiError(
        404,
        "TOURNAMENT_NOT_FOUND",
        "Tournament not found",
      ),
    );
    expect(
      await screen.findByText("Tournament not found."),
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
    const confirm = screen.getByRole("button", { name: "Confirm deletion" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    finish();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
  test("scorekeepers cannot use registration controls", () => {
    mocks.role = "scorekeeper";
    render(<CompetitorWorkspace />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Only signed-in administrators",
    );
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
