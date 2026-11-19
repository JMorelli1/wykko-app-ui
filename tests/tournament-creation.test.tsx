import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import TournamentSetup from "@/app/(protected)/(admin)/_components/AdminOverviewPage";
import { tournamentKeys } from "@/lib/tournaments/queries";

const mocks = vi.hoisted(() => ({ create: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams("view=compact&tournamentId=3"),
}));
vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => ({ create: mocks.create }),
}));
beforeEach(() => {
  vi.resetAllMocks();
});

function setup() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  client.setQueryData(tournamentKeys.list, []);
  render(
    <QueryClientProvider client={client}>
      <TournamentSetup />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("Tournament Name"), {
    target: { value: "New tournament" },
  });
  fireEvent.change(screen.getByLabelText("Venue"), {
    target: { value: "Gym" },
  });
  fireEvent.change(screen.getByLabelText("Start Date"), {
    target: { value: "2026-11-15" },
  });
  fireEvent.change(screen.getByLabelText("Start Time"), {
    target: { value: "10:00" },
  });
  return client;
}

test("an invalid creation response preserves the form and never navigates to another tournament", async () => {
  mocks.create.mockResolvedValue({ id: 0 });
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Save Tournament" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Tournament Name")).toHaveValue(
    "New tournament",
  );
  expect(mocks.push).not.toHaveBeenCalled();
});

test("creation submits once, invalidates resolution data and navigates using the returned ID", async () => {
  let finish!: (value: { id: number }) => void;
  mocks.create.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const client = setup();
  const button = screen.getByRole("button", { name: "Save Tournament" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
  await act(async () => finish({ id: 7 }));
  await waitFor(() =>
    expect(mocks.push).toHaveBeenCalledWith(
      "/competitors?view=compact&tournamentId=7",
    ),
  );
  expect(client.getQueryState(tournamentKeys.list)?.isInvalidated).toBe(true);
});
