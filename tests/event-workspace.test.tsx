import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import EventsPage from "@/app/(protected)/(admin)/events/page";
import EventWorkspace from "@/components/Events/EventWorkspace";
import { tournamentKeys } from "@/lib/tournaments/queries";
import { deferred } from "./helpers/location";

const session = vi.hoisted(() => ({
  account: null as null | { accountRole: string; permissions: string[] },
}));

vi.mock("@/components/Session", () => ({
  useSession: () => session,
}));

const fetchApi = vi.fn<typeof fetch>();

const eventsUrl = "/api/tournaments/7/events";

const sparring = {
  eventId: 41,
  tournamentId: 7,
  name: "Sparring",
  status: "SETUP",
  scorekeeperId: null,
};

const forms = {
  eventId: 42,
  tournamentId: 7,
  name: "Forms",
  status: "IN_PROGRESS",
  scorekeeperId: null,
};

const adminUser = {
  id: 1,
  firstName: "Admin",
  lastName: "User",
  email: "admin@example.com",
  accountRole: "admin",
  permissions: ["tournaments:manage"],
  createdAt: "2026-11-23T12:00:00Z",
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

const json = (body: unknown, status = 200) =>
  Response.json(body, { status });

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

const nameInput = () =>
  screen.getByRole("textbox", { name: "Event name" });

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

    if (url === `${eventsUrl}/41`) {
      return json(sparring);
    }

    if (url === "/api/users") {
      return json([adminUser, scorekeeperUser]);
    }

    if (url === "/api/auth/csrf") {
      return json({
        headerName: "X-CSRF-TOKEN",
        token: "token",
      });
    }

    throw new Error(`Unexpected request: ${url}`);
  });

  vi.stubGlobal("fetch", fetchApi);
});

afterEach(() => vi.unstubAllGlobals());

function renderWorkspace(tournamentId = 7) {
  const queryClient = new QueryClient();

  queryClient.setQueryData(
    tournamentKeys.events(tournamentId),
    [sparring, forms],
  );

  render(
    <QueryClientProvider client={queryClient}>
      <EventWorkspace tournamentId={tournamentId} />
    </QueryClientProvider>,
  );

  return queryClient;
}

async function list() {
  const queryClient = renderWorkspace();

  await screen.findByRole("button", {
    name: "Open Sparring",
  });

  return queryClient;
}

async function open() {
  const queryClient = await list();

  click("Open Sparring");

  await screen.findByRole("heading", {
    name: "Sparring",
  });

  return queryClient;
}

function mutations() {
  return fetchApi.mock.calls.filter(([, init]) =>
    ["POST", "PATCH", "DELETE"].includes(init?.method ?? ""),
  );
}

test(
  "lists the selected tournament and creates from a valid name, using the saved response",
  async () => {
    const queryClient = await list();

    expect(fetchApi).toHaveBeenCalledWith(
      eventsUrl,
      expect.objectContaining({
        method: "GET",
      }),
    );

    expect(
      screen.getByRole("link", {
        name: /Back to Overview/,
      }),
    ).toHaveAttribute(
      "href",
      "/overview?tournamentId=7",
    );

    expect(
      screen.getByText("Status: In progress"),
    ).toBeVisible();

    click("Create event");
    enterName("   ");
    click("Save event");

    expect(
      screen.getByText("Enter an event name."),
    ).toBeVisible();

    click("Cancel");

    expect(fetchApi).toHaveBeenCalledTimes(2);

    click("Create event");
    enterName(" Kata ");

    const original =
      fetchApi.getMockImplementation()!;

    fetchApi.mockImplementation((url, init) =>
      init?.method === "POST"
        ? Promise.resolve(
            json(
              {
                ...sparring,
                eventId: 43,
                name: "Saved Kata",
                status: "FINISHED",
                scorekeeperId: null,
              },
              201,
            ),
          )
        : original(url, init),
    );

    click("Save event");

    expect(
      await screen.findByRole("heading", {
        name: "Saved Kata",
      }),
    ).toBeVisible();

    expect(
      queryClient.getQueryState(
        tournamentKeys.events(7),
      )?.isInvalidated,
    ).toBe(true);

    expect(
      screen.getByText("Status: Finished"),
    ).toBeVisible();

    expect(mutations()).toEqual([
      [
        eventsUrl,
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            name: "Kata",
            judgeCount: 3,
          }),
        }),
      ],
    ]);

    click("Back to events");

    expect(
      screen.getByRole("button", {
        name: "Open Forms",
      }),
    ).toBeVisible();

    expect(
      screen.getByRole("button", {
        name: "Open Saved Kata",
      }),
    ).toBeVisible();
  },
);

test(
  "loads current detail values and patches only the name after editing",
  async () => {
    const original =
      fetchApi.getMockImplementation()!;

    fetchApi.mockImplementation((url, init) =>
      url === `${eventsUrl}/41`
        ? Promise.resolve(
            json({
              ...sparring,
              name:
                init?.method === "PATCH"
                  ? "Saved name"
                  : "Latest Sparring",
            }),
          )
        : original(url, init),
    );

    await list();

    click("Open Sparring");

    await screen.findByRole("heading", {
      name: "Latest Sparring",
    });

    click("Rename event");

    expect(nameInput()).toHaveValue(
      "Latest Sparring",
    );

    enterName("Cancelled name");

    click("Cancel");

    expect(mutations()).toEqual([]);

    click("Rename event");

    expect(nameInput()).toHaveValue(
      "Latest Sparring",
    );

    click("Save event");

    expect(mutations()).toEqual([]);

    click("Rename event");

    enterName("New name");

    click("Save event");

    expect(
      await screen.findByRole("heading", {
        name: "Saved name",
      }),
    ).toBeVisible();

    expect(mutations()).toEqual([
      [
        `${eventsUrl}/41`,
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({
            name: "New name",
          }),
        }),
      ],
    ]);
  },
);

test(
  "loads scorekeepers and shows only scorekeeper accounts for assignment",
  async () => {
    await open();

    const selector =
      await screen.findByLabelText(
        "Assigned scorekeeper",
      );

    expect(fetchApi).toHaveBeenCalledWith(
      "/api/users",
      expect.objectContaining({
        method: "GET",
      }),
    );

    expect(selector).toHaveValue("");

    expect(
      screen.getByRole("option", {
        name: "Sam Keeper",
      }),
    ).toBeVisible();

    expect(
      screen.queryByRole("option", {
        name: "Admin User",
      }),
    ).toBeNull();
  },
);

test(
  "failed save displays validation, preserves input, and suppresses repeat submission",
  async () => {
    await open();

    const pending = deferred<Response>();

    const original =
      fetchApi.getMockImplementation()!;

    fetchApi.mockImplementation((url, init) =>
      init?.method === "PATCH"
        ? pending.promise
        : original(url, init),
    );

    click("Rename event");

    enterName("Draft name");

    click("Save event");

    expect(
      screen.getByRole("button", {
        name: "Saving…",
      }),
    ).toBeDisabled();

    fireEvent.submit(
      screen.getByRole("form", {
        name: "Rename event",
      }),
    );

    await waitFor(() =>
      expect(mutations()).toHaveLength(1),
    );

    pending.resolve(
      json(
        {
          code: "INVALID_INPUT",
          message: "Invalid event.",
          fields: [
            {
              field: "name",
              message: "Name already in use.",
            },
          ],
        },
        400,
      ),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Invalid event.");

    expect(
      nameInput(),
    ).toHaveAccessibleDescription(
      "Name already in use.",
    );

    expect(nameInput()).toHaveValue(
      "Draft name",
    );

    expect(
      screen.getByRole("button", {
        name: "Save event",
      }),
    ).toBeEnabled();
  },
);

test.each([204, 409, 500])(
  "only removes the selected event after a successful deletion (%s)",
  async (status) => {
    const queryClient = await open();

    click("Delete event");

    expect(
      screen.getByRole("heading", {
        name: "Delete Sparring?",
      }),
    ).toBeVisible();

    expect(
      screen.getByText(
        "Events with entries or scores cannot be deleted.",
      ),
    ).toBeVisible();

    click("Cancel");

    expect(mutations()).toEqual([]);

    const pending = deferred<Response>();

    const original =
      fetchApi.getMockImplementation()!;

    fetchApi.mockImplementation((url, init) =>
      init?.method === "DELETE"
        ? pending.promise
        : original(url, init),
    );

    click("Delete event");
    click("Confirm deletion");

    expect(
      screen.getByRole("button", {
        name: "Deleting…",
      }),
    ).toBeDisabled();

    click("Deleting…");

    await waitFor(() =>
      expect(mutations()).toEqual([
        [
          `${eventsUrl}/41`,
          expect.objectContaining({
            method: "DELETE",
          }),
        ],
      ]),
    );

    pending.resolve(
      status === 204
        ? new Response(null, { status })
        : json(
            {
              code:
                status === 409
                  ? "EVENT_DELETE_BLOCKED"
                  : "EVENT_DELETE_FAILED",
              message:
                status === 409
                  ? "This event has entries."
                  : "Please try again later.",
            },
            status,
          ),
    );

    if (status !== 204) {
      expect(
        await screen.findByRole("alert"),
      ).toHaveTextContent(
        status === 409
          ? "This event has entries."
          : "Please try again later.",
      );

      click("Cancel");
      click("Back to events");

      expect(
        screen.getByRole("button", {
          name: "Open Sparring",
        }),
      ).toBeVisible();
    } else {
      expect(
        await screen.findByRole("button", {
          name: "Open Forms",
        }),
      ).toBeVisible();

      expect(
        screen.queryByRole("button", {
          name: "Open Sparring",
        }),
      ).toBeNull();
    }

    expect(
      screen.getByRole("button", {
        name: "Open Forms",
      }),
    ).toBeVisible();

    expect(
      queryClient.getQueryState(
        tournamentKeys.events(7),
      )?.isInvalidated,
    ).toBe(status === 204);
  },
);

test(
  "shows list loading, failure, retry and an empty response",
  async () => {
    let eventAttempts = 0;

    const original =
      fetchApi.getMockImplementation()!;

    fetchApi.mockImplementation((url, init) => {
      if (
        url === eventsUrl &&
        (!init?.method ||
          init.method === "GET")
      ) {
        eventAttempts += 1;

        if (eventAttempts === 1) {
          return Promise.reject(
            new TypeError("offline"),
          );
        }

        return Promise.resolve(json([]));
      }

      return original(url, init);
    });

    renderWorkspace();

    expect(
      screen.getByText("Loading events…"),
    ).toBeVisible();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Unable to load events.",
    );

    click("Try again");

    expect(
      await screen.findByText("No events yet."),
    ).toBeVisible();
  },
);

test(
  "shows a missing event and allows returning to the list",
  async () => {
    await list();

    fetchApi.mockResolvedValueOnce(
      json(
        {
          code: "EVENT_NOT_FOUND",
          message: "Missing event",
        },
        404,
      ),
    );

    click("Open Sparring");

    expect(
      screen.getByText("Loading event…"),
    ).toBeVisible();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Event not found.",
    );

    click("Back to events");

    expect(
      screen.getByRole("button", {
        name: "Open Forms",
      }),
    ).toBeVisible();
  },
);

test(
  "shows a missing tournament without mutation controls",
  async () => {
    fetchApi.mockResolvedValueOnce(
      json(
        {
          code: "TOURNAMENT_NOT_FOUND",
        },
        404,
      ),
    );

    renderWorkspace(999);

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Tournament not found.",
    );

    expect(
      screen.queryByRole("button", {
        name: "Create event",
      }),
    ).toBeNull();
  },
);

test.each([
  null,
  {
    accountRole: "scorekeeper",
    permissions: ["tournaments:manage"],
  },
  {
    accountRole: "admin",
    permissions: [],
  },
])(
  "uses shared role and permission checks (%s)",
  (account) => {
    session.account = account;

    render(<EventsPage />);

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("Access denied");

    expect(
      screen.queryByRole("button"),
    ).toBeNull();

    expect(fetchApi).not.toHaveBeenCalled();
  },
);