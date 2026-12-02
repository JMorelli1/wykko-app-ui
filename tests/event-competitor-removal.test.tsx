import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { EventDetails } from "@/app/(protected)/(admin)/events/_components/EventDetails";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { deferred } from "./helpers/location";

const session = vi.hoisted(() => ({
  account: null as null | { accountRole: string; permissions: string[] },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/Session", () => ({ useSession: () => session }));

const fetchApi = vi.fn<typeof fetch>();
const eventUrl = "/api/tournaments/7/events/41";
const event = {
  eventId: 41,
  tournamentId: 7,
  name: "Sparring",
  judgeCount: 3,
  ring: null,
  entryCount: 2,
  status: "SETUP",
  scorekeeperId: null,
};
const entry = (
  id: number,
  registrationId: number,
  first: string,
  last: string,
) => ({
  eventEntryId: id,
  eventId: 41,
  registrationId,
  firstName: first,
  lastName: last,
});
const ava = entry(100, 20, "Ava", "Jones");
const noah = entry(101, 21, "Noah", "Smith");
const json = (body: unknown, status = 200) => Response.json(body, { status });
const deletes = () =>
  fetchApi.mock.calls.filter(([, init]) => init?.method === "DELETE");

let entries: unknown[];
let status: string;
let removal: () => Promise<Response>;

beforeEach(() => {
  session.account = {
    accountRole: "admin",
    permissions: ["tournaments:manage"],
  };
  entries = [ava, noah];
  status = "SETUP";
  removal = async () => new Response(null, { status: 204 });
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (url, init) => {
    if (url === eventUrl)
      return json({
        ...event,
        status,
        resultState: status === "FINISHED" ? "PUBLISHED" : null,
      });
    if (url === `${eventUrl}/scores/published`) {
      return json({
        eventId: 41,
        judgeCount: 3,
        standings: [
          {
            ...ava,
            placementTotal: 3,
            average: 1,
            place: 1,
          },
        ],
      });
    }
    if (url === `${eventUrl}/scores/unpost` && init?.method === "POST") {
      status = "IN_PROGRESS";
      return new Response(null, { status: 204 });
    }
    if (url === `${eventUrl}/entries`) return json(entries);
    if (url === "/api/users") return json([]);
    if (url === "/api/auth/csrf")
      return json({ headerName: "X-CSRF-TOKEN", token: "token" });
    if (url === `${eventUrl}/entries/100` && init?.method === "DELETE") {
      const response = await removal();
      if (response.status === 204) entries = [noah];
      return response;
    }
    throw new Error(`Unexpected request: ${init?.method ?? "GET"} ${url}`);
  });
  vi.stubGlobal("fetch", fetchApi);
});
afterEach(() => vi.unstubAllGlobals());

async function open(tournamentStatus = "ACTIVE") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  queryClient.setQueryData(tournamentKeys.detail(7), {
    tournamentId: 7,
    name: "Pinecrest Fall Tournament",
    status: tournamentStatus,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <EventDetails tournamentId={7} routeId="41" />
    </QueryClientProvider>,
  );
  await within(
    await screen.findByRole("list", { name: "Event competitors" }),
  ).findByText("Ava Jones");
}

test("an administrator can un-post and edit an event while its published standings remain visible", async () => {
  status = "FINISHED";
  await open();

  const published = screen.getByRole("region", { name: "Published results" });
  expect(
    await within(published).findByRole("rowheader", { name: "Ava Jones" }),
  ).toBeVisible();
  const edit = screen.getByRole("button", { name: "Edit event" });
  expect(edit).toBeDisabled();

  const unpost = screen.getByRole("button", { name: "Un-post" });
  fireEvent.click(unpost);
  fireEvent.click(unpost);

  await waitFor(() => expect(edit).toBeEnabled());
  expect(
    within(published).getByRole("rowheader", { name: "Ava Jones" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Un-post" }),
  ).not.toBeInTheDocument();
  expect(
    fetchApi.mock.calls.filter(([url]) => url === `${eventUrl}/scores/unpost`),
  ).toEqual([
    [`${eventUrl}/scores/unpost`, expect.objectContaining({ method: "POST" })],
  ]);
});

test("a closed tournament keeps the administrator's published event read-only", async () => {
  status = "FINISHED";
  await open("CLOSED");

  expect(
    screen.getByRole("region", { name: "Published results" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Un-post" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Edit event" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Remove Ava Jones" }),
  ).not.toBeInTheDocument();
});

const removeButton = (name: string) =>
  screen.getByRole("button", { name: `Remove ${name}` });

test("confirming removal calls the API, refreshes the list and explains recalculation", async () => {
  await open();
  fireEvent.click(removeButton("Ava Jones"));

  const dialog = await screen.findByRole("dialog", {
    name: "Remove Ava Jones?",
  });
  expect(
    within(dialog).getByText(/results will need to be recalculated/i),
  ).toBeVisible();
  expect(
    within(dialog).getByText(
      /registration and entries in other events are kept/i,
    ),
  ).toBeVisible();
  expect(deletes()).toHaveLength(0);

  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );

  await waitFor(() =>
    expect(screen.queryByText("Ava Jones")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Noah Smith")).toBeInTheDocument();
  expect(screen.getByText("Total competitors: 1")).toBeInTheDocument();
  expect(
    screen.getByText(
      /Ava Jones was removed from this event\. Event results need to be recalculated\./,
    ),
  ).toBeInTheDocument();
  expect(deletes()).toHaveLength(1);
  expect(deletes()[0][1]).toMatchObject({
    headers: { "X-CSRF-TOKEN": "token" },
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("cancelling leaves the list unchanged and sends no request", async () => {
  await open();
  fireEvent.click(removeButton("Ava Jones"));
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Cancel",
    }),
  );

  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Ava Jones")).toBeInTheDocument();
  expect(screen.getByText("Noah Smith")).toBeInTheDocument();
  expect(deletes()).toHaveLength(0);
  expect(
    screen.queryByText(/was removed from this event/),
  ).not.toBeInTheDocument();
});

test("a failed removal shows the API error, keeps the row and allows retrying", async () => {
  removal = async () =>
    json({ code: "SERVER_ERROR", message: "Could not delete the entry." }, 500);
  await open();
  fireEvent.click(removeButton("Ava Jones"));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );

  expect(
    await within(dialog).findByText("Could not remove competitor."),
  ).toBeVisible();
  expect(within(dialog).getByText("Could not delete the entry.")).toBeVisible();
  expect(screen.getAllByText("Ava Jones").length).toBeGreaterThan(0);
  expect(screen.getByText("Total competitors: 2")).toBeInTheDocument();
  expect(
    screen.queryByText(/was removed from this event/),
  ).not.toBeInTheDocument();

  removal = async () => new Response(null, { status: 204 });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );
  await waitFor(() =>
    expect(screen.queryByText("Ava Jones")).not.toBeInTheDocument(),
  );
  expect(deletes()).toHaveLength(2);
});

test("a connection failure keeps the competitor visible", async () => {
  removal = async () => {
    throw new TypeError("network");
  };
  await open();
  fireEvent.click(removeButton("Ava Jones"));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );

  expect(
    await within(dialog).findByText("Could not remove competitor."),
  ).toBeVisible();
  expect(screen.getByText("Total competitors: 2")).toBeInTheDocument();
});

test("a pending removal cannot be submitted twice", async () => {
  const gate = deferred<Response>();
  removal = () => gate.promise;
  await open();
  fireEvent.click(removeButton("Ava Jones"));
  const dialog = await screen.findByRole("dialog");
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm removal",
  });
  fireEvent.click(confirm);
  fireEvent.click(confirm);

  await waitFor(() => expect(deletes()).toHaveLength(1));
  expect(
    within(dialog).getByRole("button", { name: "Removing…" }),
  ).toBeDisabled();
  gate.resolve(new Response(null, { status: 204 }));
  await waitFor(() =>
    expect(screen.queryByText("Ava Jones")).not.toBeInTheDocument(),
  );
  expect(deletes()).toHaveLength(1);
});

test("a posted event disables entry and scoring setup changes", async () => {
  status = "FINISHED";
  await open();

  expect(removeButton("Ava Jones")).toBeDisabled();
  expect(removeButton("Noah Smith")).toBeDisabled();
  for (const name of ["Add competitor", "Edit event", "Assign ring"]) {
    expect(screen.getByRole("button", { name })).toBeDisabled();
  }
  const presentation = screen.getByRole("region", {
    name: "Published results",
  });
  expect(
    await within(presentation).findByRole("rowheader", { name: "Ava Jones" }),
  ).toBeVisible();
  expect(
    screen.getByText(
      /Results have been posted, so competitors cannot be removed\./,
    ),
  ).toBeInTheDocument();
  fireEvent.click(removeButton("Ava Jones"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(deletes()).toHaveLength(0);
});

test("an event posted elsewhere is rejected by the API, refreshed, and the row stays", async () => {
  removal = async () =>
    json(
      {
        code: "EVENT_POSTED",
        message: "Competitors cannot be removed after results have been posted",
      },
      409,
    );
  await open();
  fireEvent.click(removeButton("Ava Jones"));
  const dialog = await screen.findByRole("dialog");
  status = "FINISHED";
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );

  expect(
    await within(dialog).findByText(
      "Competitors cannot be removed after results have been posted",
    ),
  ).toBeVisible();
  // The page behind the open dialog is inert, so query it with hidden: true.
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Remove Noah Smith", hidden: true }),
    ).toBeDisabled(),
  );
  expect(screen.getAllByText("Ava Jones").length).toBeGreaterThan(0);
  expect(screen.getByText("Total competitors: 2")).toBeInTheDocument();
});

test("an already-removed entry reports not found and refreshes the list", async () => {
  removal = async () => {
    entries = [noah];
    return json(
      {
        code: "EVENT_ENTRY_NOT_FOUND",
        message: "Event entry not found in the selected event",
      },
      404,
    );
  };
  await open();
  fireEvent.click(removeButton("Ava Jones"));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );

  expect(
    await within(dialog).findByText("Competitor not found."),
  ).toBeVisible();
  await waitFor(() =>
    expect(screen.getByText("Total competitors: 1")).toBeInTheDocument(),
  );
});
