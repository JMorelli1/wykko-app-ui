import { EventDetails } from "@/app/(protected)/(admin)/events/[eventId]/_components/EventDetails";
import { AssignedEventResults } from "@/app/(protected)/(scorekeeper)/myevents/[eventId]/results/_components/AssignedEventResults";
import { adminEventLinks } from "@/lib/events/url";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/components/Session", () => ({
  useSession: () => ({
    account: { accountRole: "admin", permissions: ["tournaments:manage"] },
  }),
}));

const fetchApi = vi.fn<typeof fetch>();
const eventUrl = "/api/tournaments/7/events/41";
const scoringHref = "/events/41/scoring?tournamentId=7";
const json = (body: unknown) => Response.json(body);

let resultState: string;

beforeEach(() => {
  resultState = "PUBLISHED";
  push.mockReset();
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (url, init) => {
    if (url === eventUrl)
      return json({
        eventId: 41,
        tournamentId: 7,
        name: "Sparring",
        judgeCount: 1,
        ring: null,
        entryCount: 1,
        status: "FINISHED",
        scorekeeperId: null,
        resultState,
      });
    if (url === `${eventUrl}/scores/published`)
      return json({
        eventId: 41,
        judgeCount: 1,
        standings: [
          {
            eventEntryId: 100,
            registrationId: 20,
            firstName: "Ava",
            lastName: "Jones",
            placementTotal: 10,
            average: 10,
            place: 1,
          },
        ],
      });
    if (url === `${eventUrl}/scores/unpost` && init?.method === "POST")
      return new Response(null, { status: 204 });
    if (url === `${eventUrl}/scores`) return json([]);
    if (url === `${eventUrl}/entries`) return json([]);
    if (url === "/api/users") return json([]);
    if (url === "/api/auth/csrf")
      return json({ headerName: "X-CSRF-TOKEN", token: "token" });
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  vi.stubGlobal("fetch", fetchApi);
});
afterEach(() => vi.unstubAllGlobals());

function open() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  queryClient.setQueryData(tournamentKeys.detail(7), {
    tournamentId: 7,
    name: "Pinecrest Fall Tournament",
  });
  render(
    <QueryClientProvider client={queryClient}>
      <EventDetails tournamentId={7} routeId="41" />
    </QueryClientProvider>,
  );
}

test("a posted event links to Edit scores and disables Edit event", async () => {
  open();

  expect(
    await screen.findByRole("link", { name: "Edit scores" }),
  ).toHaveAttribute("href", scoringHref);
  expect(screen.getByRole("button", { name: "Edit event" })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Unpost results" }),
  ).not.toBeInTheDocument();
});

test("unposting from the admin results page opens admin score correction", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AssignedEventResults
        tournamentId={7}
        routeId="41"
        links={adminEventLinks}
      />
    </QueryClientProvider>,
  );

  expect(
    await screen.findByRole("link", { name: "Back to events" }),
  ).toHaveAttribute("href", "/events?tournamentId=7");
  fireEvent.click(
    await screen.findByRole("button", { name: "Unpost results" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Confirm unpost" }),
  );

  await waitFor(() => expect(push).toHaveBeenCalledWith(scoringHref));
  expect(
    fetchApi.mock.calls.some(
      ([url, init]) =>
        url === `${eventUrl}/scores/unpost` && init?.method === "POST",
    ),
  ).toBe(true);
});
