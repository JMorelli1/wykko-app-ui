import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CompetitorApiError } from "@/lib/competitors/client";
import CompetitorRoster from "@/components/Competitors/CompetitorRoster";

const api = vi.hoisted(() => ({
  list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
}));
const session = vi.hoisted(() => ({
  current: { account: { accountRole: "admin" }, status: "ready" },
}));
vi.mock("@/lib/competitors/client", async (original) => ({
  ...(await original<typeof import("@/lib/competitors/client")>()),
  competitorApi: api,
}));
vi.mock("@/components/Session", () => ({ useSession: () => session.current }));

const one = { registrationId: 11, firstName: "Alex", lastName: "Morgan", email: "alex@example.com" };
const two = { registrationId: 12, firstName: "Sam", lastName: "Jones", email: "sam@example.com" };

beforeEach(() => {
  vi.resetAllMocks();
  session.current = { account: { accountRole: "admin" }, status: "ready" };
  api.list.mockResolvedValue([one, two]);
  api.get.mockResolvedValue(one);
});
afterEach(() => vi.clearAllMocks());

test("loads the selected tournament's registered competitors", async () => {
  render(<CompetitorRoster tournamentId="42" />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading registered competitors");
  expect(await screen.findByText("alex@example.com")).toBeVisible();
  expect(screen.getByText("sam@example.com")).toBeVisible();
  expect(api.list).toHaveBeenCalledWith("42");
});

test("renders an empty roster and new registration returns API saved values", async () => {
  api.list.mockResolvedValue([]);
  api.create.mockResolvedValue({ registrationId: 20, firstName: "Returned", lastName: "Value", email: "server@example.com" });
  render(<CompetitorRoster tournamentId="42" />);
  expect(await screen.findByText(/No competitors have been registered/)).toBeVisible();
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /Register competitor \/ walk-in/ }));
  await user.type(screen.getByLabelText("First name"), "Alex");
  await user.type(screen.getByLabelText("Last name"), "Morgan");
  await user.type(screen.getByLabelText("Email"), "alex@example.com");
  await user.click(screen.getByRole("button", { name: "Save registration" }));
  expect(await screen.findByText("server@example.com")).toBeVisible();
  expect(api.create).toHaveBeenCalledWith("42", { firstName: "Alex", lastName: "Morgan", email: "alex@example.com" });
});

test("loads a saved registration for editing and shows the updated API values", async () => {
  api.update.mockResolvedValue({ ...one, firstName: "ServerUpdated", email: "updated@example.com" });
  render(<CompetitorRoster tournamentId="42" />);
  await screen.findByText("alex@example.com");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Edit Alex Morgan" }));
  expect(api.get).toHaveBeenCalledWith("42", 11);
  expect(await screen.findByLabelText("Email")).toHaveValue("alex@example.com");
  await user.click(screen.getByRole("button", { name: "Save registration" }));
  expect(await screen.findByText("updated@example.com")).toBeVisible();
  expect(screen.getByText("ServerUpdated")).toBeVisible();
  expect(api.update).toHaveBeenCalledWith("42", 11, { firstName: "Alex", lastName: "Morgan", email: "alex@example.com" });
});

test("canceling edit makes no mutation", async () => {
  render(<CompetitorRoster tournamentId="42" />);
  await screen.findByText("alex@example.com");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Edit Alex Morgan" }));
  await screen.findByLabelText("Email");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByText("alex@example.com")).toBeVisible();
  expect(api.update).not.toHaveBeenCalled();
});

test("deletion targets one selected registration and leaves other registrations", async () => {
  api.remove.mockResolvedValue(undefined);
  render(<CompetitorRoster tournamentId="42" />);
  await screen.findByText("alex@example.com");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Delete Alex Morgan" }));
  await user.click(screen.getByRole("button", { name: "Confirm deletion" }));
  await waitFor(() => expect(screen.queryByText("alex@example.com")).toBeNull());
  expect(screen.getByText("sam@example.com")).toBeVisible();
  expect(api.remove).toHaveBeenCalledWith("42", 11);
});

test("refused delete retains the selected registration", async () => {
  api.remove.mockRejectedValue(new CompetitorApiError(409, "SCORES_POSTED", "Posted results prevent deletion."));
  render(<CompetitorRoster tournamentId="42" />);
  await screen.findByText("alex@example.com");
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Delete Alex Morgan" }));
  await user.click(screen.getByRole("button", { name: "Confirm deletion" }));
  expect(await screen.findByText("Posted results prevent deletion.")).toBeVisible();
  expect(screen.getByText("alex@example.com")).toBeVisible();
});

test("supports not-found and request error states", async () => {
  api.list.mockRejectedValueOnce(new CompetitorApiError(404, "NOT_FOUND", "Tournament does not exist."));
  const view = render(<CompetitorRoster tournamentId="missing" />);
  expect(await screen.findByText("Tournament not found.")).toBeVisible();
  view.unmount();
  api.list.mockRejectedValueOnce(new CompetitorApiError(503, "UNAVAILABLE", "API offline"));
  render(<CompetitorRoster tournamentId="42" />);
  expect(await screen.findByText("API offline")).toBeVisible();
  expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
});

test.each(["scorekeeper", "anonymous"])("blocks %s from registration controls", async (role) => {
  session.current = role === "anonymous"
    ? { account: { accountRole: "scorekeeper" }, status: "checking" }
    : { account: { accountRole: "scorekeeper" }, status: "ready" };
  render(<CompetitorRoster tournamentId="42" />);
  expect(screen.getByRole("alert")).toHaveTextContent("Administrator access is required");
  expect(screen.queryByRole("button", { name: /Register competitor/ })).toBeNull();
  expect(api.list).not.toHaveBeenCalled();
});
