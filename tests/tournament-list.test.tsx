import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import TournamentList from "@/components/TournamentList";
import { TournamentError } from "@/lib/tournaments/errors";
import type { Tournament } from "@/lib/tournaments/types";
import { deferred, plain, stubLocationReplace } from "./helpers/location";

const client = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
}));
const session = vi.hoisted(() => ({
  accountRole: "admin" as "admin" | "scorekeeper",
  permissions: [] as string[],
}));
vi.mock("@/components/Session", () => ({
  useSession: () => ({
    account: {
      accountRole: session.accountRole,
      permissions: session.permissions,
    },
  }),
}));

vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => client,
}));
vi.mock("@/lib/tournaments/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "America/Chicago",
}));
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({
      href,
      children,
      ...props
    }: {
      href: string;
      children?: ReactNode;
    }) => createElement("a", { href, ...props }, children),
  };
});

const sunshine: Tournament = {
  id: 1,
  name: "Sunshine Classic",
  venue: "Jinks Middle School",
  startTimestamp: "2026-09-12T15:00:00Z",
};
const southern: Tournament = {
  id: 2,
  name: "Southern Region Open",
  venue: "Dothan, AL",
  startTimestamp: "2026-11-14T15:00:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  session.accountRole = "admin";
  session.permissions = ["tournaments:manage"];
  client.list.mockResolvedValue([southern, sunshine]);
});
afterEach(() => vi.unstubAllGlobals());

describe("tournament list", () => {
  test("shows a loading state until the tournaments arrive", async () => {
    const pending = deferred<Tournament[]>();
    client.list.mockReturnValueOnce(pending.promise);
    render(<TournamentList />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading tournaments…",
    );
    pending.resolve([sunshine]);
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Sunshine Classic",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("lists saved tournament names with their start date and time", async () => {
    const { container } = render(<TournamentList />);
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Southern Region Open",
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { level: 2, name: "Sunshine Classic" }),
    ).toBeVisible();
    const times = [...container.querySelectorAll("time")];
    expect(times.map((time) => plain(time.textContent))).toEqual([
      "Nov 14, 2026, 9:00 AM CST",
      "Sep 12, 2026, 10:00 AM CDT",
    ]);
    // The exact saved instant stays available to assistive technology and scripts.
    expect(times.map((time) => time.getAttribute("datetime"))).toEqual([
      "2026-11-14T15:00:00Z",
      "2026-09-12T15:00:00Z",
    ]);
  });

  test("offers an action to open each tournament", async () => {
    render(<TournamentList />);
    const open = await screen.findByRole("link", {
      name: "Open Sunshine Classic",
    });
    expect(open).toHaveAttribute("href", "/admin/tournaments/1");
    expect(
      screen.getByRole("link", { name: "Open Southern Region Open" }),
    ).toHaveAttribute("href", "/admin/tournaments/2");
  });

  test("an administrator sees the create action", async () => {
    render(<TournamentList />);
    await screen.findByRole("heading", { level: 2, name: "Sunshine Classic" });
    expect(
      screen.getByRole("link", { name: "Create tournament" }),
    ).toHaveAttribute("href", "/admin/tournaments/new");
  });

  test("without a saved tournament it shows a message and the create action once", async () => {
    client.list.mockResolvedValue([]);
    render(<TournamentList />);
    expect(
      await screen.findByText("No tournaments have been created yet."),
    ).toBeVisible();
    expect(
      screen.getAllByRole("link", { name: "Create tournament" }),
    ).toHaveLength(1);
    expect(screen.queryByRole("list")).toBeNull();
  });

  test("an account without permission to manage tournaments sees no create action", async () => {
    session.accountRole = "scorekeeper";
    session.permissions = ["tournaments:read"];

    render(<TournamentList />);

    await screen.findByRole("heading", {
      level: 2,
      name: "Sunshine Classic",
    });

    // Scorekeepers can view tournaments but cannot create them.
    expect(
      screen.queryByRole("link", { name: "Create tournament" }),
    ).toBeNull();

    // Scorekeepers can still open tournament details.
    expect(
      screen.getByRole("link", { name: "Open Sunshine Classic" }),
    ).toHaveAttribute("href", "/scorekeeper/tournaments/1");

    expect(
      screen.getByRole("link", { name: "Open Southern Region Open" }),
    ).toHaveAttribute("href", "/scorekeeper/tournaments/2");
  });

  test("an empty list without permission explains who can create one and offers no action", async () => {
    session.permissions = [];
    client.list.mockResolvedValue([]);
    render(<TournamentList />);
    expect(
      await screen.findByText("An administrator can create the first one."),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Create tournament" }),
    ).toBeNull();
  });

  test("a failed load shows the error and recovers on retry", async () => {
    client.list.mockRejectedValueOnce(new TournamentError("CONNECTION_ERROR"));
    render(<TournamentList />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load tournaments.",
    );
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();

    const retry = deferred<Tournament[]>();
    client.list.mockReturnValueOnce(retry.promise);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading tournaments…",
    );
    retry.resolve([sunshine]);
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Sunshine Classic",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(client.list).toHaveBeenCalledTimes(2);
  });

  test.each([
    ["FORBIDDEN", "Access denied."],
    ["INVALID_RESPONSE", "Unexpected response."],
    ["API_UNAVAILABLE", "Unable to load tournaments."],
  ])("a %s failure explains what went wrong", async (code, title) => {
    client.list.mockRejectedValueOnce(new TournamentError(code, 500));
    render(<TournamentList />);
    expect(await screen.findByRole("alert")).toHaveTextContent(title);
  });

  test("an ended session sends the browser to sign in instead of showing the list", async () => {
    const replace = stubLocationReplace();
    client.list.mockRejectedValueOnce(
      new TournamentError("UNAUTHENTICATED", 401),
    );
    render(<TournamentList />);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith("/login?reason=expired"),
    );
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("a response that arrives after unmounting does not update anything", async () => {
    const pending = deferred<Tournament[]>();
    client.list.mockReturnValueOnce(pending.promise);
    const view = render(<TournamentList />);
    view.unmount();
    pending.resolve([sunshine]);
    await Promise.resolve();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });
});
