import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import EventsPage from "@/app/(protected)/(admin)/events/page";
import EventWorkspace from "@/components/Events/EventWorkspace";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { deferred } from "./helpers/location";

const session = vi.hoisted(() => ({
  account: null as null | { accountRole: string; permissions: string[] },
}));
vi.mock("@/components/Session", () => ({ useSession: () => session }));

const fetchApi = vi.fn<typeof fetch>();
const eventsUrl = "/api/tournaments/7/events";
const sparring = {
  eventId: 41,
  tournamentId: 7,
  name: "Sparring",
  judgeCount: 5,
  entryCount: 0,
  status: "SETUP",
};
const forms = {
  eventId: 42,
  tournamentId: 7,
  name: "Forms",
  judgeCount: 3,
  entryCount: 8,
  status: "IN_PROGRESS",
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
  fetchApi.mockReset();
  fetchApi.mockImplementation(async (url) => {
    if (url === eventsUrl) return json([sparring, forms]);
    if (url === `${eventsUrl}/41`) return json(sparring);
    if (url === "/api/auth/csrf")
      return json({ headerName: "X-CSRF-TOKEN", token: "token" });
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchApi);
});
afterEach(() => vi.unstubAllGlobals());

function renderWorkspace(tournamentId = 7) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(tournamentKeys.events(tournamentId), [
    sparring,
    forms,
  ]);
  render(
    <QueryClientProvider client={queryClient}>
      <EventWorkspace tournamentId={tournamentId} />
    </QueryClientProvider>,
  );
  return queryClient;
}

async function list() {
  const queryClient = renderWorkspace();
  await screen.findByRole("button", { name: "Open Sparring" });
  return queryClient;
}

async function open() {
  const queryClient = await list();
  click("Open Sparring");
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
  expect(
    sparringCard.getByText("Current Ring").nextElementSibling,
  ).toHaveTextContent(/^Unavailable$/);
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
      screen.getByRole("button", { name: "Open Latest Sparring" }),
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
  expect(screen.getByRole("button", { name: "Open Sparring" })).toBeVisible();
  expect(screen.queryByText("Stale name")).toBeNull();
  expect(mutations()).toEqual([]);
});

test("links back to the selected tournament Overview", async () => {
  await list();
  expect(
    screen.getByRole("link", { name: /Back to Overview/ }),
  ).toHaveAttribute("href", "/overview?tournamentId=7");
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
  expect(
    await screen.findByRole("heading", { name: "Saved Kata" }),
  ).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    queryClient.getQueryState(tournamentKeys.events(7))?.isInvalidated,
  ).toBe(true);
  expect(screen.getByText("Status: Finished")).toBeVisible();
  expect(mutations()).toEqual([
    [
      eventsUrl,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Kata", judgeCount: 7 }),
      }),
    ],
  ]);
  click("Back to events");
  expect(screen.getByRole("button", { name: "Open Forms" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Open Saved Kata" })).toBeVisible();
  expect(
    within(screen.getByRole("article", { name: "Saved Kata" })).getByText("7"),
  ).toBeVisible();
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

test("retains the created event when the initial list returns late", async () => {
  const pendingList = deferred<Response>();
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) => {
    if (url !== eventsUrl) return original(url, init);
    if (init?.method === "POST")
      return Promise.resolve(
        json({ ...sparring, eventId: 43, name: "Kata" }, 201),
      );
    return pendingList.promise;
  });
  renderWorkspace();
  click("Create event");
  enterName("Kata");
  click("Save event");
  await screen.findByRole("heading", { name: "Kata" });
  await act(async () => {
    pendingList.resolve(json([sparring, forms]));
  });
  click("Back to events");
  expect(screen.getByRole("button", { name: "Open Sparring" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Open Kata" })).toBeVisible();
});

test("keeps the created event details when an earlier Open request returns late", async () => {
  await list();
  const pendingOpen = deferred<Response>();
  const original = fetchApi.getMockImplementation()!;
  fetchApi.mockImplementation((url, init) => {
    if (url === `${eventsUrl}/41`) return pendingOpen.promise;
    if (init?.method === "POST")
      return Promise.resolve(
        json({ ...sparring, eventId: 43, name: "Kata" }, 201),
      );
    return original(url, init);
  });
  click("Open Sparring");
  click("Create event");
  enterName("Kata");
  click("Save event");
  await screen.findByRole("heading", { name: "Kata" });
  await act(async () => {
    pendingOpen.resolve(json(sparring));
  });
  expect(screen.getByRole("heading", { name: "Kata" })).toBeVisible();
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
  await list();
  click("Open Sparring");
  await screen.findByRole("heading", { name: "Latest Sparring" });
  click("Rename event");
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
  click("Rename event");
  expect(nameInput()).toHaveValue("Latest Sparring");
  click("Save event");
  expect(mutations()).toEqual([]);
  click("Rename event");
  enterName("New name");
  click("Save event");
  expect(
    await screen.findByRole("heading", { name: "Saved name" }),
  ).toHaveFocus();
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
  expect(
    await screen.findByRole("heading", { name: "Saved name" }),
  ).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
  click("Back to events");
  expect(screen.getByRole("button", { name: "Open Saved name" })).toBeVisible();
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
  click("Rename event");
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
  click("Rename event");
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
    const queryClient = await open();
    click("Delete event");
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
    click("Delete event");
    const dialog = within(
      screen.getByRole("dialog", { name: "Delete Sparring?" }),
    );
    click("Confirm deletion");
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
      click("Back to events");
      expect(
        screen.getByRole("button", { name: "Open Sparring" }),
      ).toBeVisible();
    } else {
      expect(
        await screen.findByRole("button", { name: "Open Forms" }),
      ).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "Open Sparring" }),
      ).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
    }
    expect(screen.getByRole("button", { name: "Open Forms" })).toBeVisible();
    expect(
      queryClient.getQueryState(tournamentKeys.events(7))?.isInvalidated,
    ).toBe(status === 204);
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
  await list();
  fetchApi.mockResolvedValueOnce(
    json({ code: "EVENT_NOT_FOUND", message: "Missing event" }, 404),
  );
  click("Open Sparring");
  expect(screen.getByText("Loading event…")).toBeVisible();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Event not found.",
  );
  click("Back to events");
  expect(screen.getByRole("button", { name: "Open Forms" })).toBeVisible();
});

test("shows a missing tournament without mutation controls", async () => {
  fetchApi.mockResolvedValueOnce(json({ code: "TOURNAMENT_NOT_FOUND" }, 404));
  renderWorkspace(999);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Tournament not found.",
  );
  expect(screen.queryByRole("button", { name: "Create event" })).toBeNull();
});

test.each([
  null,
  { accountRole: "scorekeeper", permissions: ["tournaments:manage"] },
  {
    accountRole: "admin",
    permissions: [],
  },
])("uses shared role and permission checks (%s)", (account) => {
  session.account = account;
  render(<EventsPage />);
  expect(screen.getByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.queryByRole("button")).toBeNull();
  expect(fetchApi).not.toHaveBeenCalled();
});
