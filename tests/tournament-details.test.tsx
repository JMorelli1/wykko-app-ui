import { ApiError } from "@/lib/api/errors";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import TournamentDetails from "@/components/TournamentDetails";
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
  tournamentId: 7,
  name: "Sunshine Classic",
  venue: "Jinks Middle School",
  startTimestamp: "2026-09-12T15:00:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  client.get.mockResolvedValue(sunshine);
  session.accountRole = "admin";
  session.permissions = ["tournaments:manage"];
});
afterEach(() => vi.unstubAllGlobals());

describe("tournament details", () => {
  test("shows a loading state, then retrieves and displays the selected tournament", async () => {
    const pending = deferred<Tournament>();
    client.get.mockReturnValueOnce(pending.promise);
    const { container } = render(<TournamentDetails id="7" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading tournament…");

    pending.resolve(sunshine);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Sunshine Classic",
      }),
    ).toBeVisible();
    expect(client.get).toHaveBeenCalledExactlyOnceWith("7");
    expect(screen.getByText("Jinks Middle School")).toBeVisible();
    const time = container.querySelector("time");
    expect(plain(time?.textContent ?? null)).toBe("Sep 12, 2026, 10:00 AM CDT");
    expect(time).toHaveAttribute("datetime", "2026-09-12T15:00:00Z");
    expect(
      screen.getByText("Shown in your time zone (America/Chicago)"),
    ).toBeVisible();
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("is read-only: it offers no way to change or delete the tournament", async () => {
    render(<TournamentDetails id="7" />);
    await screen.findByRole("heading", { level: 1, name: "Sunshine Classic" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Manage events" })).toHaveAttribute(
      "href",
      "/events?tournamentId=7",
    );
    expect(
      screen.getByRole("link", { name: "← All tournaments" }),
    ).toHaveAttribute("href", "/admin/tournaments");
  });

  test("confirms a just-created tournament from what the API returned", async () => {
    render(<TournamentDetails id="7" justCreated />);
    // Wait for the retrieved record first: the loading message is also a status.
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Sunshine Classic",
      }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Tournament created.");
    expect(client.get).toHaveBeenCalledExactlyOnceWith("7");
  });

  test("shows no success message when simply opening a tournament", async () => {
    render(<TournamentDetails id="7" />);
    await screen.findByRole("heading", { level: 1, name: "Sunshine Classic" });
    expect(screen.queryByText("Tournament created.")).toBeNull();
  });

  test.each([
    ["TOURNAMENT_NOT_FOUND", 404],
    ["INVALID_ID", 400],
  ])(
    "a %s response shows a not-found message with a way back, not a retry",
    async (code, status) => {
      client.get.mockRejectedValueOnce(new ApiError(code, status));
      render(<TournamentDetails id="999" />);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Tournament not found.",
      );
      expect(
        screen.getByRole("link", { name: "Back to tournaments" }),
      ).toHaveAttribute("href", "/admin/tournaments");
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(screen.queryByText("Jinks Middle School")).toBeNull();
    },
  );

  test("a failed retrieval shows the error and recovers on retry", async () => {
    client.get.mockRejectedValueOnce(new ApiError("CONNECTION_ERROR"));
    render(<TournamentDetails id="7" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load this tournament.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Sunshine Classic",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(client.get).toHaveBeenCalledTimes(2);
  });

  test.each([
    ["FORBIDDEN", "Access denied."],
    ["INVALID_RESPONSE", "Unexpected response."],
  ])("a %s failure is explained", async (code, title) => {
    client.get.mockRejectedValueOnce(new ApiError(code, 500));
    render(<TournamentDetails id="7" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(title);
  });

  test("an ended session sends the browser to sign in", async () => {
    const replace = stubLocationReplace();
    client.get.mockRejectedValueOnce(
      new ApiError("UNAUTHENTICATED", 401),
    );
    render(<TournamentDetails id="7" />);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith("/login?reason=expired"),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("opening a different tournament retrieves that one", async () => {
    const view = render(<TournamentDetails id="7" />);
    await screen.findByRole("heading", { level: 1, name: "Sunshine Classic" });
    client.get.mockResolvedValueOnce({
      ...sunshine,
      tournamentId: 8,
      name: "Southern Region Open",
      venue: "Dothan, AL",
    });
    view.rerender(<TournamentDetails id="8" />);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Southern Region Open",
      }),
    ).toBeVisible();
    expect(client.get).toHaveBeenLastCalledWith("8");
  });
});
