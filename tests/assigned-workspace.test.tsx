import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AssignedWorkspace } from "@/components/Workspace/AssignedWorkspace";
vi.mock("@/components/Session", () => ({
  useSession: () => ({
    account: {
      id: 4,
      firstName: null,
      lastName: null,
      email: "keeper@example.com",
      accountRole: "scorekeeper",
    },
  }),
}));
const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
afterEach(() => vi.unstubAllGlobals());
function workspace(id: number) {
  const tournament = {
    tournamentId: 8,
    name: "Winter Cup",
    status: "CLOSED",
    startTimestamp: "2026-12-01T15:00:00Z",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json([tournament])),
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AssignedWorkspace id={id}>
        {(closed) => <p>{closed ? "Read-only results" : "Editable event"}</p>}
      </AssignedWorkspace>
    </QueryClientProvider>,
  );
}
test("opens a closed assignment read-only", async () => {
  workspace(8);
  expect(await screen.findByText("Read-only results")).toBeVisible();
});
test("a link to an unassigned tournament does not open its event workspace", async () => {
  workspace(9);
  expect(
    await screen.findByText("Tournament assignment unavailable."),
  ).toBeVisible();
  expect(screen.queryByText("Editable event")).toBeNull();
  expect(screen.queryByText("Read-only results")).toBeNull();
});
