import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import TournamentForm from "@/components/TournamentForm";
import { TournamentError } from "@/lib/tournaments/errors";
import type { Tournament } from "@/lib/tournaments/types";
import { deferred, stubLocationReplace } from "./helpers/location";

const client = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));
const session = vi.hoisted(() => ({ permissions: [] as string[] }));
const browser = vi.hoisted(() => ({
  zone: "America/Chicago" as string | undefined,
}));

vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => client,
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/tournaments/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => browser.zone,
}));
vi.mock("@/components/Session", () => ({
  useSession: () => ({ account: { permissions: session.permissions } }),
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

const saved: Tournament = {
  id: 7,
  name: "Sunshine Classic",
  venue: "Jinks Middle School",
  startTimestamp: "2026-09-12T15:00:00Z",
};

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;
const fill = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const fillValid = () => {
  fill("Tournament name", "Sunshine Classic");
  fill("Venue", "Jinks Middle School");
  fill("Start date", "2026-09-12");
  fill("Start time", "10:00");
};
const submit = () =>
  fireEvent.click(
    screen.getByRole("button", { name: /^(Create tournament|Creating…)$/ }),
  );

beforeEach(() => {
  vi.resetAllMocks();
  session.permissions = ["tournaments:manage"];
  browser.zone = "America/Chicago";
  client.create.mockResolvedValue(saved);
});
afterEach(() => vi.unstubAllGlobals());

describe("create form: validation", () => {
  test("blank fields show what to correct and send no request", () => {
    render(<TournamentForm />);
    submit();
    expect(screen.getByText("Enter a tournament name.")).toBeVisible();
    expect(screen.getByText("Enter a venue.")).toBeVisible();
    expect(screen.getByText("Choose a start date.")).toBeVisible();
    expect(screen.getByText("Choose a start time.")).toBeVisible();
    expect(client.create).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    expect(field("Tournament name")).toHaveFocus();
    expect(field("Tournament name")).toBeInvalid();
  });

  test("a name of only spaces counts as blank", () => {
    render(<TournamentForm />);
    fillValid();
    fill("Tournament name", "   ");
    fill("Venue", "   ");
    submit();
    expect(screen.getByText("Enter a tournament name.")).toBeVisible();
    expect(screen.getByText("Enter a venue.")).toBeVisible();
    expect(client.create).not.toHaveBeenCalled();
  });

  test("a missing time is reported on its own", () => {
    render(<TournamentForm />);
    fillValid();
    fill("Start time", "");
    submit();
    expect(screen.getByText("Choose a start time.")).toBeVisible();
    expect(screen.queryByText("Choose a start date.")).toBeNull();
    expect(field("Start time")).toHaveFocus();
    expect(client.create).not.toHaveBeenCalled();
  });

  test("a missing date is reported on its own", () => {
    render(<TournamentForm />);
    fillValid();
    fill("Start date", "");
    submit();
    expect(screen.getByText("Choose a start date.")).toBeVisible();
    expect(screen.queryByText("Choose a start time.")).toBeNull();
    expect(client.create).not.toHaveBeenCalled();
  });

  test("a time that does not exist in the shown time zone is rejected", () => {
    browser.zone = "America/New_York";
    render(<TournamentForm />);
    fillValid();
    fill("Start date", "2026-03-08");
    fill("Start time", "02:30");
    submit();
    expect(
      screen.getByText(/doesn’t exist on 2026-03-08 in America\/New_York/),
    ).toBeVisible();
    expect(client.create).not.toHaveBeenCalled();
  });

  test("names and venues longer than the API accepts are rejected", () => {
    render(<TournamentForm />);
    fillValid();
    fill("Tournament name", "x".repeat(256));
    submit();
    expect(screen.getByText("Use 255 characters or fewer.")).toBeVisible();
    expect(client.create).not.toHaveBeenCalled();
  });

  test("correcting a field clears its message", () => {
    render(<TournamentForm />);
    submit();
    expect(screen.getByText("Enter a venue.")).toBeVisible();
    fill("Venue", "Jinks Middle School");
    expect(screen.queryByText("Enter a venue.")).toBeNull();
    expect(screen.getByText("Enter a tournament name.")).toBeVisible();
  });
});

describe("create form: time zone", () => {
  test("shows the time zone the start is entered in and links it to the time field", () => {
    render(<TournamentForm />);
    fillValid();
    expect(
      screen.getByText(/Time zone: America\/Chicago \(CDT, UTC-05:00\)\./),
    ).toBeVisible();
    expect(field("Start time")).toHaveAccessibleDescription(
      /Time zone: America\/Chicago/,
    );
  });

  test("the offset follows the selected date, not today's", () => {
    render(<TournamentForm />);
    fillValid();
    fill("Start date", "2027-01-16");
    expect(
      screen.getByText(/America\/Chicago \(CST, UTC-06:00\)/),
    ).toBeVisible();
  });

  test("says so while the time zone is still being detected", () => {
    browser.zone = undefined;
    render(<TournamentForm />);
    expect(screen.getByText("Detecting your time zone…")).toBeVisible();
  });
});

describe("create form: saving", () => {
  test("sends the agreed request and opens the saved tournament", async () => {
    render(<TournamentForm />);
    fill("Tournament name", "  Sunshine Classic ");
    fill("Venue", " Jinks Middle School  ");
    fill("Start date", "2026-09-12");
    fill("Start time", "10:00");
    submit();
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledExactlyOnceWith(
        "/admin/tournaments/7?created=1",
      ),
    );
    expect(client.create).toHaveBeenCalledExactlyOnceWith({
      name: "Sunshine Classic",
      venue: "Jinks Middle School",
      startTimestamp: "2026-09-12T10:00:00-05:00",
    });
  });

  test.each([
    ["America/Chicago", "2026-09-12", "10:00", "2026-09-12T15:00:00Z"],
    ["America/New_York", "2026-01-15", "09:30", "2026-01-15T14:30:00Z"],
    ["Asia/Kolkata", "2026-09-12", "20:30", "2026-09-12T15:00:00Z"],
    ["America/New_York", "2026-11-01", "01:30", "2026-11-01T05:30:00Z"],
    ["Pacific/Auckland", "2026-09-12", "10:00", "2026-09-11T22:00:00Z"],
  ])(
    "%s %s %s is sent as the same instant, %s",
    async (zone, date, time, utc) => {
      browser.zone = zone;
      render(<TournamentForm />);
      fillValid();
      fill("Start date", date);
      fill("Start time", time);
      submit();
      await waitFor(() => expect(client.create).toHaveBeenCalledTimes(1));
      const { startTimestamp } = client.create.mock.calls[0][0];
      expect(startTimestamp).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/,
      );
      expect(Date.parse(startTimestamp)).toBe(Date.parse(utc));
      // The wall-clock time the admin typed is what the request shows.
      expect(startTimestamp.startsWith(`${date}T${time}:00`)).toBe(true);
    },
  );

  test("prevents repeat submissions while saving", async () => {
    const pending = deferred<Tournament>();
    client.create.mockReturnValueOnce(pending.promise);
    render(<TournamentForm />);
    fillValid();
    submit();
    const saving = screen.getByRole("button", { name: "Creating…" });
    expect(saving).toBeDisabled();
    expect(field("Tournament name")).toHaveAttribute("readonly");
    submit();
    fireEvent.submit(saving.closest("form")!);
    fireEvent.submit(saving.closest("form")!);
    expect(client.create).toHaveBeenCalledTimes(1);

    pending.resolve(saved);
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(client.create).toHaveBeenCalledTimes(1);
  });

  test("a failed save keeps every entry, reports the failure and never reports success", async () => {
    client.create.mockRejectedValueOnce(
      new TournamentError("TOURNAMENT_SAVE_FAILED", 500),
    );
    render(<TournamentForm />);
    fillValid();
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The tournament wasn’t saved.",
    );
    expect(field("Tournament name")).toHaveValue("Sunshine Classic");
    expect(field("Venue")).toHaveValue("Jinks Middle School");
    expect(field("Start date")).toHaveValue("2026-09-12");
    expect(field("Start time")).toHaveValue("10:00");
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByText("Tournament created.")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create tournament" }),
    ).toBeEnabled();
    expect(field("Tournament name")).not.toHaveAttribute("readonly");
  });

  test("after a failed save the same entries can be submitted again", async () => {
    client.create.mockRejectedValueOnce(
      new TournamentError("TOURNAMENT_SAVE_FAILED", 500),
    );
    render(<TournamentForm />);
    fillValid();
    submit();
    await screen.findByRole("alert");
    submit();
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledExactlyOnceWith(
        "/admin/tournaments/7?created=1",
      ),
    );
    expect(client.create).toHaveBeenCalledTimes(2);
    expect(client.create.mock.calls[1][0]).toEqual(
      client.create.mock.calls[0][0],
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("shows the API's validation errors beside the fields and keeps the entries", async () => {
    client.create.mockRejectedValueOnce(
      new TournamentError("INVALID_INPUT", 400, [
        { field: "name", message: "name is required" },
        {
          field: "startTimestamp",
          message:
            "startTimestamp must be a valid ISO-8601 date-time with an explicit offset",
        },
      ]),
    );
    render(<TournamentForm />);
    fillValid();
    submit();
    expect(await screen.findByText("name is required")).toBeVisible();
    expect(
      screen.getByText(/startTimestamp must be a valid ISO-8601/),
    ).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Check the highlighted fields.",
    );
    expect(field("Tournament name")).toBeInvalid();
    expect(field("Start date")).toBeInvalid();
    expect(field("Venue")).toHaveValue("Jinks Middle School");
    expect(router.push).not.toHaveBeenCalled();
  });

  test("a lost connection says the save could not be confirmed and keeps the entries", async () => {
    client.create.mockRejectedValueOnce(
      new TournamentError("CONNECTION_ERROR"),
    );
    render(<TournamentForm />);
    fillValid();
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn’t confirm the tournament was saved.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Check the tournament list",
    );
    expect(field("Tournament name")).toHaveValue("Sunshine Classic");
    expect(router.push).not.toHaveBeenCalled();
  });

  test("a rejected CSRF token asks the person to try again and keeps the entries", async () => {
    client.create.mockRejectedValueOnce(
      new TournamentError("INVALID_CSRF", 403),
    );
    render(<TournamentForm />);
    fillValid();
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please try again.",
    );
    expect(field("Venue")).toHaveValue("Jinks Middle School");
    expect(
      screen.getByRole("button", { name: "Create tournament" }),
    ).toBeEnabled();
  });

  test("a refused request explains the account lacks permission", async () => {
    client.create.mockRejectedValueOnce(new TournamentError("FORBIDDEN", 403));
    render(<TournamentForm />);
    fillValid();
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Access denied.",
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  test("an ended session sends the browser to sign in", async () => {
    const replace = stubLocationReplace();
    client.create.mockRejectedValueOnce(
      new TournamentError("UNAUTHENTICATED", 401),
    );
    render(<TournamentForm />);
    fillValid();
    submit();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledExactlyOnceWith("/login?reason=expired"),
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("create form: permissions", () => {
  test("shows the form to an account that can manage tournaments", () => {
    render(<TournamentForm />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Create tournament" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      "/admin/tournaments",
    );
  });

  test.each([[[]], [["scores:write", "scores:calculate"]]])(
    "hides the form and every create control from an account with permissions %j",
    (permissions) => {
      session.permissions = permissions;
      render(<TournamentForm />);
      expect(screen.getByRole("alert")).toHaveTextContent("Access denied.");
      expect(screen.queryByLabelText("Tournament name")).toBeNull();
      expect(
        screen.queryByRole("button", { name: /create tournament/i }),
      ).toBeNull();
      expect(
        screen.getByRole("link", { name: "Back to tournaments" }),
      ).toBeVisible();
    },
  );
});
