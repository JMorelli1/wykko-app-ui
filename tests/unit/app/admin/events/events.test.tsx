import { EventDetails } from "@/app/(protected)/(admin)/events/[eventId]/_components/EventDetails";
import { EventsList } from "@/app/(protected)/(admin)/events/_components/EventsList";
import { createEventClient } from "@/lib/events/client";
import { eventKeys } from "@/lib/events/queries";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { deferred } from "@/tests/helpers";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const session = vi.hoisted(() => ({
  account: null as null | { accountRole: string; permissions: string[] },
}));
const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: new URLSearchParams("tournamentId=7"),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/events",
  useSearchParams: () => router.params,
}));
vi.mock("@/components/Session", () => ({ useSession: () => session }));

const fetchApi = vi.fn<typeof fetch>();
const eventsUrl = "/api/tournaments/7/events";
const sparring = {
  eventId: 41,
  tournamentId: 7,
  name: "Sparring",
  judgeCount: 5,
  ring: null,
  entryCount: 0,
  status: "SETUP",
  scorekeeperId: null,
};
const forms = {
  eventId: 42,
  tournamentId: 7,
  name: "Forms",
  judgeCount: 3,
  ring: null,
  entryCount: 8,
  status: "IN_PROGRESS",
  scorekeeperId: null,
};
const scorekeeperUser = {
  id: 2,
  firstName: "Sam",
  lastName: "Keeper",
  email: "sam@example.com",
  accountRole: "scorekeeper",
  permissions: [],
  createdAt: "2026-11-23T12:00:00Z",
};
const json = (body: unknown, status = 200) => Response.json(body, { status });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const nameInput = () => screen.getByRole("textbox", { name: "Event name" });
const enterName = (value: string) =>
  fireEvent.change(nameInput(), { target: { value } });

beforeEach(() => {
  session.account = {
    accountRole: "admin",
    permissions: ["tournaments:manage"],
  };
  router.push.mockClear();
  router.replace.mockClear();
  router.params = new URLSearchParams("tournamentId=7");
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (url) => {
    if (url === eventsUrl) return json([sparring, forms]);
    if (url === `${eventsUrl}/41`) return json(sparring);
    if (url === `${eventsUrl}/41/entries`) return json([]);
    if (url === "/api/users") return json([scorekeeperUser]);
    if (url === "/api/auth/csrf")
      return json({ headerName: "X-CSRF-TOKEN", token: "token" });
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchApi);
});
afterEach(() => vi.unstubAllGlobals());

function renderWorkspace(tournamentId = 7, eventId?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  queryClient.setQueryData(tournamentKeys.detail(tournamentId), {
    tournamentId,
    name: "Pinecrest Fall Tournament",
  });
  render(
    <QueryClientProvider client={queryClient}>
      {eventId === undefined ? (
        <EventsList tournamentId={tournamentId} />
      ) : (
        <EventDetails tournamentId={tournamentId} routeId={eventId} />
      )}
    </QueryClientProvider>,
  );
  return queryClient;
}

async function list() {
  const queryClient = renderWorkspace();
  await screen.findByRole("link", { name: "Open Sparring" });
  return queryClient;
}

async function open() {
  const queryClient = renderWorkspace(7, "41");
  await screen.findByRole("heading", { name: "Sparring" });
  return queryClient;
}

function mutations() {
  return fetchApi.mock.calls.filter(([, init]) =>
    ["POST", "PATCH", "DELETE"].includes(init?.method ?? ""),
  );
}

test("shows each saved event with its status and API-backed card fields", async () => {
  const olderResponse = {
    ...forms,
    eventId: 43,
    name: "Legacy event",
    entryCount: undefined,
    status: "FINISHED",
  };
  fetchApi.mockResolvedValueOnce(json([sparring, forms, olderResponse]));
  await list();

  const sparringCard = within(
    screen.getByRole("article", { name: "Sparring" }),
  );
  const formsCard = within(screen.getByRole("article", { name: "Forms" }));
  const legacyCard = within(
    screen.getByRole("article", { name: "Legacy event" }),
  );
  expect(sparringCard.getByText("Setup")).toHaveAttribute(
    "data-variant",
    "inactive",
  );
  expect(formsCard.getByText("In progress")).toHaveAttribute(
    "data-variant",
    "info",
  );
  expect(legacyCard.getByText("Finished")).toHaveAttribute(
    "data-variant",
    "success",
  );
  for (const label of ["Ring", "Scorekeeper"]) {
    expect(sparringCard.getByText(label).nextElementSibling).toHaveTextContent(
      "Assignment required",
    );
  }
  for (const flag of sparringCard.getAllByText("Assignment required")) {
    expect(flag).toHaveAttribute("data-variant", "warning");
  }
  expect(
    sparringCard.getByText("Competitors Registered").nextElementSibling,
  ).toHaveTextContent(/^0$/);
  expect(
    formsCard.getByText("Competitors Registered").nextElementSibling,
  ).toHaveTextContent(/^8$/);
  expect(
    legacyCard.getByText("Competitors Registered").nextElementSibling,
  ).toHaveTextContent(/^Unavailable$/);
  expect(
    sparringCard.getByText("Judge Positions").nextElementSibling,
  ).toHaveTextContent(/^5$/);
  expect(fetchApi).toHaveBeenCalledTimes(1);
});

test.each(["Edit", "Delete"])(
  "loads and retries the %s shortcut inside a dialog over the list",
  async (action) => {
    await list();
    const pending = deferred<Response>();
    fetchApi.mockReturnValueOnce(pending.promise);
    fetchApi.mockResolvedValueOnce(
      json({ ...sparring, name: "Latest Sparring" }),
    );

    click(`${action} Sparring`);
    const editing = action === "Edit";
    const dialog = within(
      screen.getByRole("dialog", {
        name: editing ? "Edit event" : "Delete Sparring?",
      }),
    );
    expect(dialog.getByRole("status")).toHaveTextContent("Loading event…");
    expect(
      dialog.queryByRole("button", {
        name: editing ? "Save event" : "Confirm deletion",
      }),
    ).toBeNull();
    expect(screen.getByText("Forms")).toBeVisible();
    pending.reject(new TypeError("offline"));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Unable to open event.",
    );
    fireEvent.click(dialog.getByRole("button", { name: "Try again" }));
    if (editing) {
      expect(
        await dialog.findByRole("textbox", { name: "Event name" }),
      ).toHaveValue("Latest Sparring");
    } else {
      expect(
        await dialog.findByRole("heading", { name: "Delete Latest Sparring?" }),
      ).toBeVisible();
      expect(
        dialog.getByRole("button", { name: "Confirm deletion" }),
      ).toBeVisible();
    }
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(
      await screen.findByRole("link", { name: "Open Latest Sparring" }),
    ).toBeVisible();
    expect(mutations()).toEqual([]);
    expect(
      fetchApi.mock.calls.filter(([url]) => url === `${eventsUrl}/41`),
    ).toHaveLength(2);
  },
);

test("ignores an event response after the loading dialog is dismissed", async () => {
  await list();
  const stale = deferred<Response>();
  fetchApi.mockReturnValueOnce(stale.promise);
  click("Edit Sparring");
  expect(screen.getByRole("dialog", { name: "Edit event" })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();

  click("Delete Sparring");
  const dialog = within(
    screen.getByRole("dialog", { name: "Delete Sparring?" }),
  );
  await dialog.findByRole("button", { name: "Confirm deletion" });
  await act(async () => {
    stale.resolve(json({ ...sparring, name: "Stale name" }));
  });
  fireEvent.click(dialog.getByRole("button", { name: "Close dialog" }));

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("link", { name: "Open Sparring" })).toBeVisible();
  expect(screen.queryByText("Stale name")).toBeNull();
  expect(mutations()).toEqual([]);
});

test("creates an event with the selected judge count and uses the saved response", async () => {
  const queryClient = await list();
  expect(fetchApi).toHaveBeenCalledWith(
    eventsUrl,
    expect.objectContaining({ method: "GET" }),
  );
  expect(screen.getByText("In progress")).toBeVisible();
  const trigger = screen.getByRole("button", { name: "Create event" });
  click("Create event");
  const dialog = within(screen.getByRole("dialog", { name: "Create event" }));
  expect(screen.getByText("In progress")).toBeVisible();
  enterName("   ");
  click("Save event");
  expect(dialog.getByText("Enter an event name.")).toBeVisible();
  expect(nameInput()).toHaveFocus();
  click("Cancel");
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(fetchApi).toHaveBeenCalledTimes(1);

  click("Create event");
  expect(nameInput()).toHaveValue("");
  expect(screen.getByRole("button", { name: "3 Judges" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  click("7 Judges");
  click("7 Judges");
  expect(screen.getByRole("button", { name: "7 Judges" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  enterName(" Kata ");
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    init?.method === "POST"
      ? Promise.resolve(
          json(
            {
              ...sparring,
              eventId: 43,
              name: "Saved Kata",
              judgeCount: 7,
              status: "FINISHED",
            },
            201,
          ),
        )
      : original(url, init),
  );
  click("Save event");
  expect(await screen.findByText('Event "Saved Kata" created.')).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: "Create event" })).toHaveFocus();
  expect(
    queryClient.getQueryState(tournamentKeys.events(7))?.isInvalidated,
  ).toBe(true);
  expect(mutations()).toEqual([
    [
      eventsUrl,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Kata", judgeCount: 7 }),
      }),
    ],
  ]);
  expect(screen.getByRole("link", { name: "Open Forms" })).toBeVisible();
  expect(
    await screen.findByRole("link", { name: "Open Saved Kata" }),
  ).toBeVisible();
  expect(
    within(screen.getByRole("article", { name: "Saved Kata" })).getByText("7"),
  ).toBeVisible();
});

test("creating under a filter that hides the new event shows all events", async () => {
  router.params = new URLSearchParams("tournamentId=7&status=in-progress");
  renderWorkspace();
  await screen.findByRole("link", { name: "Open Forms" });
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    init?.method === "POST"
      ? Promise.resolve(json({ ...sparring, eventId: 43, name: "Kata" }, 201))
      : original(url, init),
  );
  fireEvent.change(screen.getByRole("searchbox", { name: "Search events" }), {
    target: { value: "Forms" },
  });
  click("Create event");
  enterName("Kata");
  click("Save event");
  expect(await screen.findByText('Event "Kata" created.')).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith("/events?tournamentId=7", {
    scroll: false,
  });
  expect(screen.getByRole("searchbox", { name: "Search events" })).toHaveValue(
    "",
  );
});

test("creates in the dialog without losing the draft on failure or submitting twice", async () => {
  await list();
  const pending = deferred<Response>();
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    init?.method === "POST" ? pending.promise : original(url, init),
  );
  click("Create event");
  const dialog = within(screen.getByRole("dialog", { name: "Create event" }));
  enterName("Draft event");
  click("5 Judges");
  click("Save event");
  expect(dialog.getByRole("button", { name: "5 Judges" })).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await userEvent.keyboard("{Escape}");
  fireEvent.submit(dialog.getByRole("form", { name: "Create event" }));
  await waitFor(() => expect(mutations()).toHaveLength(1));

  pending.resolve(
    json(
      {
        code: "INVALID_INPUT",
        message: "Invalid event.",
        fields: [
          { field: "name", message: "Name already in use." },
          { field: "judgeCount", message: "This judge count is unavailable." },
        ],
      },
      400,
    ),
  );
  expect(await dialog.findByRole("alert")).toHaveTextContent("Invalid event.");
  expect(nameInput()).toHaveValue("Draft event");
  expect(nameInput()).toHaveAccessibleDescription("Name already in use.");
  expect(
    dialog.getByRole("group", { name: "Judge count" }),
  ).toHaveAccessibleDescription("This judge count is unavailable.");
  expect(dialog.getByRole("button", { name: "5 Judges" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(dialog.getByRole("button", { name: "Save event" })).toBeEnabled();
});

test("reloads the complete event list when creation beats the initial list", async () => {
  const pendingList = deferred<Response>();
  const created = { ...sparring, eventId: 43, name: "Kata" };
  const original = fetchApi.getMockImplementation()!;
  let saved = false;
  fetchApi.mockImplementation((url, init) => {
    if (url !== eventsUrl) return original(url, init);
    if (init?.method === "POST") {
      saved = true;
      return Promise.resolve(json(created, 201));
    }
    return saved
      ? Promise.resolve(json([sparring, forms, created]))
      : pendingList.promise;
  });
  const queryClient = renderWorkspace();
  click("Create event");
  enterName("Kata");
  click("Save event");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(router.push).not.toHaveBeenCalled();
  await act(async () => {
    pendingList.resolve(json([sparring, forms]));
  });
  expect(await screen.findByRole("link", { name: "Open Kata" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Open Sparring" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Open Forms" })).toBeVisible();
  expect(queryClient.getQueryData(eventKeys.detail(7, 43))).toEqual(created);
});

test("a pending create cannot navigate after switching tournaments", async () => {
  const pendingSave = deferred<Response>();
  const created = { ...sparring, eventId: 43, name: "Kata" };
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) => {
    if (url === eventsUrl && init?.method === "POST")
      return pendingSave.promise;
    if (url === "/api/tournaments/8/events") return Promise.resolve(json([]));
    return original(url, init);
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = (id: number) => (
    <QueryClientProvider client={client}>
      <EventsList key={id} tournamentId={id} />
    </QueryClientProvider>
  );
  const { rerender } = render(view(7));
  await screen.findByRole("link", { name: "Open Sparring" });
  click("Create event");
  enterName("Kata");
  click("Save event");
  await waitFor(() => expect(mutations()).toHaveLength(1));
  rerender(view(8));
  expect(await screen.findByText("No events yet.")).toBeVisible();
  await act(async () => pendingSave.resolve(json(created, 201)));
  expect(client.getQueryData(eventKeys.detail(7, 43))).toEqual(created);
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("loads current detail values and preserves the judge count when renaming", async () => {
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    url === `${eventsUrl}/41`
      ? Promise.resolve(
          json({
            ...sparring,
            name: init?.method === "PATCH" ? "Saved name" : "Latest Sparring",
          }),
        )
      : original(url, init),
  );
  renderWorkspace(7, "41");
  await screen.findByRole("heading", { name: "Latest Sparring" });
  click("Edit event");
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(
    within(dialog).getByRole("textbox", { name: "Event name" }),
  ).toHaveValue("Latest Sparring");
  expect(screen.getByText("Latest Sparring")).toBeVisible();
  expect(
    within(dialog).getByRole("button", { name: "5 Judges" }),
  ).toHaveAttribute("aria-pressed", "true");
  enterName("   ");
  click("Save event");
  expect(within(dialog).getByText("Enter an event name.")).toBeVisible();
  expect(nameInput()).toHaveFocus();
  enterName("Cancelled name");
  click("Cancel");
  expect(mutations()).toEqual([]);
  click("Edit event");
  expect(nameInput()).toHaveValue("Latest Sparring");
  click("Save event");
  expect(mutations()).toEqual([]);
  click("Edit event");
  enterName("New name");
  click("Save event");
  expect(
    await screen.findByRole("heading", { name: "Saved name" }),
  ).toBeVisible();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Edit event" })).toHaveFocus(),
  );
  expect(mutations()).toEqual([
    [
      `${eventsUrl}/41`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ name: "New name", judgeCount: 5 }),
      }),
    ],
  ]);
});

test("editing from a card opens the saved event details", async () => {
  await list();
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    init?.method === "PATCH"
      ? Promise.resolve(json({ ...sparring, name: "Saved name" }))
      : original(url, init),
  );

  click("Edit Sparring");
  await screen.findByRole("textbox", { name: "Event name" });
  enterName("New name");
  click("Save event");
  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith("/events/41?tournamentId=7"),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("link", { name: "Open Saved name" })).toBeVisible();
});

test("can change the judge count on an event with a previously saved count outside the presets", async () => {
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    url === `${eventsUrl}/41`
      ? Promise.resolve(
          json({ ...sparring, judgeCount: init?.method === "PATCH" ? 3 : 1 }),
        )
      : original(url, init),
  );
  await open();
  click("Edit event");
  expect(screen.getByRole("button", { name: "1 Judge" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  click("3 Judges");
  click("Save event");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(mutations()).toEqual([
    [
      `${eventsUrl}/41`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ name: "Sparring", judgeCount: 3 }),
      }),
    ],
  ]);
});

test("failed save displays validation, preserves input, and suppresses repeat submission", async () => {
  await open();
  const pending = deferred<Response>();
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) =>
    init?.method === "PATCH" ? pending.promise : original(url, init),
  );
  click("Edit event");
  const dialog = within(screen.getByRole("dialog", { name: "Edit event" }));
  enterName("Draft name");
  click("Save event");
  expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Close dialog" })).toBeDisabled();
  await userEvent.keyboard("{Escape}");
  fireEvent.submit(dialog.getByRole("form", { name: "Rename event" }));
  await waitFor(() => expect(mutations()).toHaveLength(1));
  pending.resolve(
    json(
      {
        code: "INVALID_INPUT",
        message: "Invalid event.",
        fields: [{ field: "name", message: "Name already in use." }],
      },
      400,
    ),
  );
  expect(await dialog.findByRole("alert")).toHaveTextContent("Invalid event.");
  expect(nameInput()).toHaveAccessibleDescription("Name already in use.");
  expect(nameInput()).toHaveValue("Draft name");
  expect(screen.getByRole("button", { name: "Save event" })).toBeEnabled();
});

test.each([204, 409, 500])(
  "only removes the selected event after a successful deletion (%s)",
  async (status) => {
    await list();
    click("Delete Sparring");
    const confirmation = screen.getByRole("dialog", {
      name: "Delete Sparring?",
    });
    expect(
      within(confirmation).getByText(
        "Events with entries or scores cannot be deleted.",
      ),
    ).toBeVisible();
    click("Cancel");
    expect(mutations()).toEqual([]);

    const pending = deferred<Response>();
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation((url, init) =>
      init?.method === "DELETE" ? pending.promise : original(url, init),
    );
    click("Delete Sparring");
    const dialog = within(
      screen.getByRole("dialog", { name: "Delete Sparring?" }),
    );
    fireEvent.click(
      await dialog.findByRole("button", { name: "Confirm deletion" }),
    );
    expect(dialog.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    click("Deleting…");
    await waitFor(() =>
      expect(mutations()).toEqual([
        [`${eventsUrl}/41`, expect.objectContaining({ method: "DELETE" })],
      ]),
    );
    pending.resolve(
      status === 204
        ? new Response(null, { status })
        : json(
            {
              code:
                status === 409 ? "EVENT_DELETE_BLOCKED" : "EVENT_DELETE_FAILED",
              message:
                status === 409
                  ? "This event has entries."
                  : "Please try again later.",
            },
            status,
          ),
    );
    if (status !== 204) {
      expect(await dialog.findByRole("alert")).toHaveTextContent(
        status === 409 ? "This event has entries." : "Please try again later.",
      );
      click("Cancel");
      expect(screen.getByRole("link", { name: "Open Sparring" })).toBeVisible();
    } else {
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.queryByRole("link", { name: "Open Sparring" })).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
    }
    expect(screen.getByRole("link", { name: "Open Forms" })).toBeVisible();
  },
);

test("shows list loading, failure, retry and an empty response", async () => {
  fetchApi
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(json([]));
  renderWorkspace();
  expect(screen.getByText("Loading events…")).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to load events.",
  );
  click("Try again");
  expect(await screen.findByText("No events yet.")).toBeVisible();
});

test("shows a missing event and allows returning to the list", async () => {
  fetchApi.mockResolvedValueOnce(
    json({ code: "EVENT_NOT_FOUND", message: "Missing event" }, 404),
  );
  renderWorkspace(7, "41");
  expect(screen.getByText("Loading event…")).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Event not found.",
  );
  expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute(
    "href",
    "/events?tournamentId=7",
  );
});

test.each(["DUPLICATE_EVENT_ENTRY", "EVENT_ENTRY_LOCKED"])(
  "shows a roster conflict and refreshes the affected data (%s)",
  async (code) => {
    const sam = {
      registrationId: 2,
      tournamentId: 7,
      firstName: "Sam",
      lastName: "Rivera",
    };
    let conflicted = false;
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation(async (url, init) => {
      if (url === "/api/tournaments/7/competitors") return json([sam]);
      if (url === `${eventsUrl}/41/entries` && init?.method === "POST") {
        conflicted = true;
        return json(
          { code, message: "The competitor could not be added." },
          409,
        );
      }
      if (
        conflicted &&
        code === "DUPLICATE_EVENT_ENTRY" &&
        url === `${eventsUrl}/41/entries`
      )
        return json([{ ...sam, eventEntryId: 3, eventId: 41 }]);
      if (
        conflicted &&
        code === "EVENT_ENTRY_LOCKED" &&
        url === `${eventsUrl}/41`
      )
        return json({ ...sparring, status: "IN_PROGRESS" });
      return original(url, init);
    });

    await open();
    await userEvent.click(
      screen.getByRole("button", { name: "Add competitors" }),
    );
    const dialog = within(
      screen.getByRole("dialog", { name: "Add competitors" }),
    );
    await userEvent.click(
      await dialog.findByRole("checkbox", { name: /Sam Rivera/ }),
    );
    await userEvent.click(
      dialog.getByRole("button", { name: "Add competitors" }),
    );
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "The competitor could not be added.",
    );
    expect(
      await dialog.findByText(
        code === "DUPLICATE_EVENT_ENTRY"
          ? "No eligible competitors in this tournament."
          : "This event is no longer in setup.",
      ),
    ).toBeVisible();
    expect(
      dialog.getByRole("button", { name: "Add competitors" }),
    ).toBeDisabled();
  },
);

test("refreshes the ring choices if another event takes the selected ring", async () => {
  const rings = [1, 2].map((ringId) => ({
    ringId,
    tournamentId: 7,
    name: `Ring ${ringId}`,
    location: null,
  }));
  let conflicted = false;
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === "/api/tournaments/7/rings") return json(rings);
    if (url === `${eventsUrl}/assignToRing`) {
      conflicted = true;
      return json(
        {
          code: "RING_ALREADY_ASSIGNED",
          message: "Ring 1 is already assigned.",
        },
        409,
      );
    }
    if (url === eventsUrl && conflicted)
      return json([sparring, { ...forms, ring: rings[0] }]);
    return original(url, init);
  });

  await open();
  await userEvent.click(screen.getByRole("button", { name: "Assign ring" }));
  const dialog = within(screen.getByRole("dialog", { name: "Assign ring" }));
  await userEvent.click(await dialog.findByRole("radio", { name: "Ring 1" }));
  await userEvent.click(dialog.getByRole("button", { name: "Assign ring" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Ring 1 is already assigned.",
  );
  await waitFor(() =>
    expect(dialog.queryByRole("radio", { name: "Ring 1" })).toBeNull(),
  );
  expect(dialog.getByRole("radio", { name: "Ring 2" })).toBeInTheDocument();
  expect(dialog.getByRole("button", { name: "Assign ring" })).toBeDisabled();
});

test("shows a missing tournament without mutation controls", async () => {
  fetchApi.mockResolvedValueOnce(json({ code: "TOURNAMENT_NOT_FOUND" }, 404));
  renderWorkspace(999);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tournament not found.",
  );
  expect(screen.queryByRole("button", { name: "Create event" })).toBeNull();
});

const mainRing = {
  ringId: 1,
  tournamentId: 7,
  name: "Main Ring",
  location: null,
};

test("marks setup cards ready only when both assignments are saved", async () => {
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === eventsUrl)
      return json([
        { ...sparring, name: "Ring only", ring: mainRing },
        {
          ...sparring,
          eventId: 42,
          name: "Scorekeeper only",
          scorekeeperId: 2,
        },
        {
          ...sparring,
          eventId: 43,
          name: "Sparring",
          ring: mainRing,
          scorekeeperId: 2,
        },
        { ...forms, eventId: 44, ring: mainRing, scorekeeperId: 99 },
      ]);
    return original(url, init);
  });
  await list();

  const ready = within(screen.getByRole("article", { name: "Sparring" }));
  expect(ready.getByText("Ready to start")).toHaveAttribute(
    "data-variant",
    "success",
  );
  expect(ready.getByText("Main Ring")).toHaveAttribute(
    "data-variant",
    "success",
  );
  expect(await ready.findByText("Sam Keeper")).toHaveAttribute(
    "data-variant",
    "success",
  );

  for (const [name, label] of [
    ["Ring only", "Scorekeeper"],
    ["Scorekeeper only", "Ring"],
  ]) {
    const card = within(screen.getByRole("article", { name }));
    expect(card.getByText("Setup")).toBeVisible();
    expect(card.getByText(label).nextElementSibling).toHaveTextContent(
      "Assignment required",
    );
  }

  const inProgress = within(screen.getByRole("article", { name: "Forms" }));
  expect(inProgress.getByText("In progress")).toBeVisible();
  expect(inProgress.getByText("Scorekeeper #99")).toBeVisible();
  expect(
    fetchApi.mock.calls.filter(([url]) => url === "/api/users"),
  ).toHaveLength(1);
});

test("shows saved ring names in cards and details without fetching rings", async () => {
  const assigned = { ...sparring, ring: mainRing };
  fetchApi.mockResolvedValueOnce(json([assigned]));
  await list();
  const card = screen.getByRole("article", { name: "Sparring" });
  expect(within(card).getByText("Main Ring")).toBeVisible();
  fetchApi.mockResolvedValueOnce(json(assigned));
  await open();
  await screen.findByRole("button", { name: "Update ring" });
  expect(screen.getAllByText("Main Ring")).toHaveLength(2);
  expect(
    await screen.findByText("No competitors in this event yet."),
  ).toBeVisible();
  expect(fetchApi.mock.calls.map(([url]) => url)).not.toContain(
    "/api/tournaments/7/rings",
  );
});

test.each([undefined, { ringId: 1 }, 1])(
  "rejects malformed or missing rings (%s)",
  async (ring) => {
    const event = { ...sparring, ring };
    fetchApi
      .mockResolvedValueOnce(json([event]))
      .mockResolvedValueOnce(json(event));
    const client = createEventClient(7);
    await expect(client.list()).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
    await expect(client.get(41)).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  },
);

test("assigns a ring with matching identities and updates both event caches", async () => {
  const assigned = { ...sparring, entryCount: undefined, ring: mainRing };
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === "/api/tournaments/7/rings") return json([mainRing]);
    if (url === `${eventsUrl}/assignToRing`) return json(assigned);
    return original(url, init);
  });
  const cache = await open();
  await userEvent.click(screen.getByRole("button", { name: "Assign ring" }));
  const dialog = within(screen.getByRole("dialog", { name: "Assign ring" }));
  await userEvent.click(
    await dialog.findByRole("radio", { name: "Main Ring" }),
  );
  await userEvent.click(dialog.getByRole("button", { name: "Assign ring" }));
  expect(await screen.findByText("Event ring updated.")).toBeVisible();
  expect(mutations()[0]?.[1]?.body).toBe(
    JSON.stringify({ eventId: 41, ringId: 1 }),
  );
  expect(cache.getQueryData(eventKeys.detail(7, 41))).toEqual(assigned);
  expect(cache.getQueryData(tournamentKeys.events(7))).toEqual([
    { ...assigned, entryCount: sparring.entryCount },
    forms,
  ]);
});
test("assigns a scorekeeper and updates the event cache", async () => {
  const assigned = {
    ...sparring,
    entryCount: undefined,
    scorekeeperId: 2,
  };

  const original = fetchApi.getMockImplementation()!;

  fetchApi.mockImplementation(async (url, init) => {
    if (url === `${eventsUrl}/assignScorekeeper`) {
      return json(assigned);
    }

    return original(url, init);
  });

  const cache = await open();
  cache.setQueryData(tournamentKeys.events(7), [sparring, forms]);
  const assign = screen.getByRole("button", { name: "Assign scorekeeper" });

  await userEvent.click(assign);
  const dialog = within(
    screen.getByRole("dialog", { name: "Assign scorekeeper" }),
  );
  await userEvent.click(
    await dialog.findByRole("radio", { name: "Sam Keeper" }),
  );
  expect(mutations()).toHaveLength(0);
  await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(mutations()).toHaveLength(0);
  expect(assign).toHaveFocus();

  await userEvent.click(assign);
  const reopened = within(
    screen.getByRole("dialog", { name: "Assign scorekeeper" }),
  );
  const confirm = reopened.getByRole("button", { name: "Update" });
  expect(confirm).toBeDisabled();
  expect(reopened.queryByRole("button", { name: "Unassign" })).toBeNull();
  await userEvent.click(reopened.getByRole("radio", { name: "Sam Keeper" }));
  await userEvent.click(confirm);

  expect(
    await screen.findByText("Scorekeeper assignment updated."),
  ).toBeVisible();

  expect(mutations()[0]?.[1]?.body).toBe(
    JSON.stringify({
      eventId: 41,
      scorekeeperId: 2,
    }),
  );

  expect(cache.getQueryData(eventKeys.detail(7, 41))).toEqual(assigned);
  expect(cache.getQueryData(tournamentKeys.events(7))).toEqual([
    { ...assigned, entryCount: sparring.entryCount },
    forms,
  ]);
  expect(screen.getByText("Sam Keeper")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Update scorekeeper" }),
  ).toHaveFocus();
});

test("keeps the saved scorekeeper on failure and retries unassignment", async () => {
  const message = "The tournament or event identifier is invalid.";
  const original = fetchApi.getMockImplementation()!;
  const assigned = { ...sparring, scorekeeperId: 2 };
  const retry = deferred<Response>();
  let requests = 0;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === `${eventsUrl}/41`) return json(assigned);
    if (url === `${eventsUrl}/assignScorekeeper`) {
      requests++;
      return requests === 1
        ? json({ code: "INVALID_ID", message }, 400)
        : retry.promise;
    }
    return original(url, init);
  });

  const cache = await open();
  const savedName = await screen.findByText("Sam Keeper");
  await userEvent.click(
    screen.getByRole("button", { name: "Update scorekeeper" }),
  );
  const dialog = within(
    screen.getByRole("dialog", { name: "Update scorekeeper" }),
  );
  const update = dialog.getByRole("button", { name: "Update" });
  const unassigned = dialog.getByRole("button", { name: "Unassign" });
  expect(update).toBeDisabled();
  expect(update.nextElementSibling).toBe(unassigned);
  expect(unassigned).toHaveAttribute("data-variant", "secondary");
  expect(dialog.queryByRole("radio", { name: "Unassigned" })).toBeNull();
  await userEvent.click(unassigned);

  expect(await dialog.findByRole("alert")).toHaveTextContent(message);
  expect(savedName).toHaveTextContent("Sam Keeper");
  expect(unassigned).toBeEnabled();
  expect(cache.getQueryData(eventKeys.detail(7, 41))).toEqual(assigned);

  await userEvent.click(unassigned);
  expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  retry.resolve(json(sparring));
  expect(
    await screen.findByText("Scorekeeper assignment updated."),
  ).toBeVisible();
  expect(mutations().map(([, init]) => init?.body)).toEqual([
    JSON.stringify({ eventId: 41, scorekeeperId: null }),
    JSON.stringify({ eventId: 41, scorekeeperId: null }),
  ]);
  expect(cache.getQueryData(eventKeys.detail(7, 41))).toEqual(sparring);
  expect(
    screen.getByText("Assigned Scorekeeper").nextElementSibling,
  ).toHaveTextContent("Unassigned");
});

test("shows the empty scorekeeper roster and disables confirmation", async () => {
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation(async (url, init) =>
    url === "/api/users" ? json([]) : original(url, init),
  );
  await open();
  await userEvent.click(
    screen.getByRole("button", { name: "Assign scorekeeper" }),
  );
  const dialog = within(
    screen.getByRole("dialog", { name: "Assign scorekeeper" }),
  );
  expect(await dialog.findByText("No scorekeepers available.")).toBeVisible();
  expect(dialog.getByRole("button", { name: "Update" })).toBeDisabled();
});

test("opens posted events on their results page and others on details", async () => {
  fetchApi.mockResolvedValueOnce(
    json([
      { ...sparring, status: "FINISHED", resultState: "PUBLISHED" },
      forms,
    ]),
  );
  await list();

  expect(screen.getByRole("link", { name: "Open Sparring" })).toHaveAttribute(
    "href",
    "/events/41/results?tournamentId=7",
  );
  expect(screen.getByRole("link", { name: "Open Forms" })).toHaveAttribute(
    "href",
    "/events/42?tournamentId=7",
  );
});

test("hides scorekeeper assignment on published events", async () => {
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === `${eventsUrl}/41`)
      return json({
        ...sparring,
        status: "FINISHED",
        resultState: "PUBLISHED",
      });
    return original(url, init);
  });
  await open();
  expect(screen.getByRole("link", { name: "Edit scores" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Assign scorekeeper" }),
  ).not.toBeInTheDocument();
});

test.each([
  { ...sparring, eventId: 42, ring: mainRing },
  { ...sparring, tournamentId: 8, ring: mainRing },
  { ...sparring, ring: { ...mainRing, ringId: 2 } },
  { ...sparring, ring: { ...mainRing, tournamentId: 8 } },
  sparring,
])("rejects an assignment response with mismatched identity", async (event) => {
  fetchApi.mockImplementation(async (url) =>
    url === "/api/auth/csrf"
      ? json({ headerName: "X-CSRF-TOKEN", token: "token" })
      : json(event),
  );
  await expect(createEventClient(7).assignRing(41, 1)).rejects.toMatchObject({
    code: "INVALID_RESPONSE",
  });
});

test("refreshes cached ring choices on reopening", async () => {
  let listedEvents: unknown = [sparring, forms];
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation(async (url, init) => {
    if (url === "/api/tournaments/7/rings") return json([mainRing]);
    if (url === eventsUrl) return json(listedEvents);
    return original(url, init);
  });

  await open();
  await userEvent.click(screen.getByRole("button", { name: "Assign ring" }));
  const dialog = within(screen.getByRole("dialog", { name: "Assign ring" }));
  expect(await dialog.findByRole("radio", { name: "Main Ring" })).toBeVisible();
  await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  listedEvents = [sparring, { ...forms, ring: mainRing }];
  await userEvent.click(screen.getByRole("button", { name: "Assign ring" }));
  expect(
    await screen.findByText("No available rings in this tournament."),
  ).toBeVisible();
  expect(
    fetchApi.mock.calls.filter(([url]) => url === "/api/tournaments/7/rings"),
  ).toHaveLength(2);
});

test.each(["duplicate", "locked", "uncertain"] as const)(
  "keeps successful additions and handles a later %s result",
  async (scenario) => {
    const roster = ["Sam", "Jordan", "Morgan"].map((firstName, index) => ({
      registrationId: index + 1,
      tournamentId: 7,
      firstName,
      lastName: "Rivera",
    }));
    const entries: Array<
      (typeof roster)[number] & { eventEntryId: number; eventId: number }
    > = [];
    const attempted: number[] = [];
    let verificationFailures = 0;
    let locked = false;
    const original = fetchApi.getMockImplementation()!;
    fetchApi.mockImplementation(async (url, init) => {
      if (url === "/api/tournaments/7/competitors") return json(roster);
      if (url === `${eventsUrl}/41`)
        return json({ ...sparring, status: locked ? "IN_PROGRESS" : "SETUP" });
      if (url !== `${eventsUrl}/41/entries`) return original(url, init);
      if (init?.method !== "POST") {
        if (verificationFailures > 0) {
          verificationFailures--;
          return json({ message: "Unavailable" }, 503);
        }
        return json(entries);
      }
      const { registrationId } = JSON.parse(String(init.body));
      attempted.push(registrationId);
      const entry = {
        ...roster[registrationId - 1],
        eventEntryId: registrationId,
        eventId: 41,
      };
      if (registrationId === 2) {
        if (scenario === "locked") {
          locked = true;
          return json(
            { code: "EVENT_ENTRY_LOCKED", message: "Event locked." },
            409,
          );
        }
        entries.push(entry);
        if (scenario === "duplicate")
          return json(
            { code: "DUPLICATE_EVENT_ENTRY", message: "Already entered." },
            409,
          );
        verificationFailures = 1;
        throw new Error("Connection lost after committing the entry");
      }
      entries.push(entry);
      return json(entry, 201);
    });

    const cache = await open();
    const user = userEvent.setup();
    const add = screen.getByRole("button", { name: "Add competitors" });
    await user.click(add);
    const dialog = within(
      screen.getByRole("dialog", { name: "Add competitors" }),
    );
    for (const { firstName } of roster)
      await user.click(
        await dialog.findByRole("checkbox", { name: new RegExp(firstName) }),
      );
    const submit = dialog.getByRole("button", { name: "Add competitors" });
    await user.click(submit);

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      scenario === "duplicate" ? "2 added" : "1 added",
    );
    expect(cache.getQueryData(eventKeys.entries(7, 41))).toEqual(
      expect.arrayContaining([expect.objectContaining({ registrationId: 1 })]),
    );

    if (scenario === "duplicate") {
      expect(attempted).toEqual([1, 2, 3]);
      expect(dialog.getByRole("alert")).toHaveTextContent(
        "Jordan Rivera (#2). Already entered.",
      );
      expect(submit).toBeDisabled();
    } else if (scenario === "locked") {
      expect(attempted).toEqual([1, 2]);
      expect(
        await dialog.findByText("This event is no longer in setup."),
      ).toBeVisible();
      expect(submit).toBeDisabled();
    } else {
      expect(attempted).toEqual([1, 2]);
      expect(submit).toBeDisabled();
      await user.click(dialog.getByRole("button", { name: "Check roster" }));
      await waitFor(() => expect(submit).toBeEnabled());
      expect(
        dialog.queryByRole("checkbox", { name: /Jordan/ }),
      ).not.toBeInTheDocument();
      expect(dialog.getByRole("checkbox", { name: /Morgan/ })).toBeChecked();
      await user.click(submit);
      expect(await screen.findByText("1 competitor added.")).toBeVisible();
      expect(attempted).toEqual([1, 2, 3]);
      expect(screen.getByText("Total competitors: 3")).toBeVisible();
    }
  },
);

test("filters events by status from the URL and replaces the URL on change", async () => {
  router.params = new URLSearchParams("tournamentId=7&status=in-progress");
  renderWorkspace();
  await screen.findByRole("link", { name: "Open Forms" });

  const filters = within(
    screen.getByRole("group", { name: "Filter events by status" }),
  );
  expect(
    filters.getByRole("button", { name: "In progress (1)" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(filters.getByRole("button", { name: "All (2)" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(screen.queryByRole("article", { name: "Sparring" })).toBeNull();

  fireEvent.click(filters.getByRole("button", { name: "Setup (1)" }));
  const target = new URL(router.replace.mock.calls[0][0], "http://localhost");
  expect(target.pathname).toBe("/events");
  expect(target.searchParams.get("status")).toBe("setup");
  expect(target.searchParams.get("tournamentId")).toBe("7");
  expect(router.replace.mock.calls[0][1]).toEqual({ scroll: false });

  fireEvent.click(filters.getByRole("button", { name: "All (2)" }));
  const cleared = new URL(router.replace.mock.calls[1][0], "http://localhost");
  expect(cleared.searchParams.has("status")).toBe(false);
});

test("an empty status filter offers a way back to every event", async () => {
  router.params = new URLSearchParams("tournamentId=7&status=finished");
  renderWorkspace();
  expect(
    await screen.findByText("No events match your search and status filter."),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Show all events" }));
  const target = new URL(router.replace.mock.calls[0][0], "http://localhost");
  expect(target.searchParams.has("status")).toBe(false);
});

test("ignores an unknown status filter", async () => {
  router.params = new URLSearchParams("tournamentId=7&status=bogus");
  await list();
  expect(screen.getByRole("article", { name: "Forms" })).toBeVisible();
});
